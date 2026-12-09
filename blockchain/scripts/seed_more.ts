import { ethers } from "hardhat";
import * as fs from "fs";

const Stage = {
  Registered:        0,
  Harvested:         1,
  WarehouseReceived: 2,
  InTransit:         3,
  Delivered:         4,
} as const;

const ZERO_HASH = ethers.zeroPadBytes("0x", 32);

const BATCHES = [
  {
    batchId:      "AG004",
    cropName:     "Sharbati Wheat",
    farmLocation: "Sehore, Madhya Pradesh",
    farmerName:   "Devendra Sharma",
    harvestDate:  1710500000n, // March 15, 2024
  },
  {
    batchId:      "AG005",
    cropName:     "Royal Apples",
    farmLocation: "Kotgarh, Shimla, Himachal Pradesh",
    farmerName:   "Anil Chauhan",
    harvestDate:  1724500000n, // Aug 24, 2024
  },
  {
    batchId:      "AG006",
    cropName:     "Green Cardamom",
    farmLocation: "Idukki, Kerala",
    farmerName:   "Joseph Mathew",
    harvestDate:  1728500000n, // Oct 10, 2024
  },
  {
    // Tamper detection test case: registered on blockchain as Red Onions from Nashik
    batchId:      "AG007",
    cropName:     "Red Onions",
    farmLocation: "Lasalgaon, Nashik, Maharashtra",
    farmerName:   "Balasaheb Shinde",
    harvestDate:  1675000000n, // Jan 2023
  },
];

const JOURNEYS: Record<string, { stage: number; location: string; notes: string }[]> = {
  AG004: [
    { stage: Stage.Harvested,         location: "Sehore Farm Plot 4, MP",            notes: "15 quintals premium Sharbati wheat harvested, golden bold grains" },
    { stage: Stage.WarehouseReceived, location: "MP State Warehousing Corp, Sehore", notes: "Moisture 10.5%, clean grading A, sealed in jute bags" },
    { stage: Stage.InTransit,         location: "NH-46 Sehore-Bhopal Highway",       notes: "Covered logistics transport, permit #MP-882" },
    { stage: Stage.Delivered,         location: "Bhopal Grain Terminal, APMC Karond",notes: "Received by Annapurna Flour Mills, passed quality test" },
  ],
  AG005: [
    { stage: Stage.Harvested,         location: "Kotgarh High-Altitude Orchard, HP", notes: "4.5 tonnes handpicked Royal Delicious apples, 2200m altitude" },
    { stage: Stage.WarehouseReceived, location: "HPMC CA Storage, Parwanoo",         notes: "Stored at 1°C, Controlled Atmosphere nitrogen packaging" },
  ],
  AG006: [
    { stage: Stage.Harvested,         location: "Cardamom Hills Estate, Vandanmedu", notes: "8mm bold green pods harvested, first picking of season" },
    { stage: Stage.WarehouseReceived, location: "Spices Board Unit, Bodinayakanur",  notes: "Wood-fired kiln cured, aroma grade Extra Bold" },
    { stage: Stage.InTransit,         location: "NH-85 en route to Kochi Port",      notes: "Export container KL-07-CD-9901, moisture 9%" },
  ],
  AG007: [
    { stage: Stage.Harvested,         location: "Lasalgaon Onion Mandi Plot 2",      notes: "Standard commercial grade red onions, 5 tonnes" },
    { stage: Stage.Delivered,         location: "Nashik Local Cold Storage",         notes: "Sold at local auction, batch closed Jan 2023" },
  ],
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const contractAddress = "0x85FdD5f946db0a444E0A0c6954D43e76e288556d";
  console.log(`Seeding batches on AgroChain at: ${contractAddress}`);

  const [signer] = await ethers.getSigners();
  console.log(`Using signer: ${signer.address}`);

  const AgroChainFactory = await ethers.getContractFactory("AgroChain");
  const contract = AgroChainFactory.attach(contractAddress) as any;

  for (const b of BATCHES) {
    console.log(`\nChecking batch ${b.batchId}...`);
    const existing = await contract.getBatch(b.batchId);
    if (existing.exists) {
      console.log(`Batch ${b.batchId} already exists on-chain. Skipping register.`);
    } else {
      console.log(`Registering ${b.batchId} (${b.cropName})...`);
      const tx = await contract.registerBatch(
        b.batchId,
        b.cropName,
        b.farmLocation,
        b.farmerName,
        b.harvestDate
      );
      console.log(`Tx sent: ${tx.hash}. Waiting for confirmation...`);
      await tx.wait(1);
      console.log(`Registered ${b.batchId}!`);
      await sleep(2000);
    }

    const events = JOURNEYS[b.batchId] || [];
    const eventCount = await contract.getJourneyEventCount(b.batchId);
    console.log(`Batch ${b.batchId} currently has ${eventCount} events.`);

    if (Number(eventCount) < events.length) {
      for (let i = Number(eventCount); i < events.length; i++) {
        const ev = events[i];
        console.log(`Adding event [${ev.stage}] at "${ev.location}"...`);
        const tx = await contract.addJourneyEvent(
          b.batchId,
          ev.stage,
          ev.location,
          ev.notes,
          ZERO_HASH
        );
        console.log(`Tx sent: ${tx.hash}`);
        await tx.wait(1);
        await sleep(2000);
      }
    }
  }

  console.log("\nAll additional batches successfully seeded on Ethereum Sepolia!");
}

main().catch((err) => {
  console.error("Seed script failed:", err);
  process.exit(1);
});
