/**
 * seed.ts – Register three demo crop batches (AG001, AG002, AG003) and add
 * 3–4 journey events each on the deployed AgroChain contract.
 *
 * NOTE: The seeding wallet (deployer) is the on-chain transaction sender.
 * Farmer names are illustrative/mock and are NOT proof of real identity.
 *
 * Usage:
 *   npx hardhat run scripts/seed.ts --network sepolia
 *
 * Requires deployed.json to exist (run deploy.ts first).
 */

import { ethers, network } from "hardhat";
import { AgroChain } from "../typechain-types";
import * as fs from "fs";

// Stage enum values must match the contract
const Stage = {
  Registered:        0,
  Harvested:         1,
  WarehouseReceived: 2,
  InTransit:         3,
  Delivered:         4,
} as const;

const ZERO_HASH = ethers.zeroPadBytes("0x", 32);

// ─── Mock batch data ──────────────────────────────────────────────────────────
const BATCHES = [
  {
    batchId:      "AG001",
    cropName:     "Tomatoes",
    farmLocation: "Nashik, Maharashtra",
    farmerName:   "Ramesh Patil (mock)",
    harvestDate:  1700000000n, // 2023-11-14 UTC
  },
  {
    batchId:      "AG002",
    cropName:     "Rice",
    farmLocation: "Thanjavur, Tamil Nadu",
    farmerName:   "Suresh Kumar (mock)",
    harvestDate:  1700086400n, // +1 day
  },
  {
    batchId:      "AG003",
    cropName:     "Mangoes",
    farmLocation: "Ratnagiri, Maharashtra",
    farmerName:   "Priya Desai (mock)",
    harvestDate:  1700172800n, // +2 days
  },
];

// ─── Mock journey events ──────────────────────────────────────────────────────
type JourneyStep = {
  stage:    number;
  location: string;
  notes:    string;
};

const JOURNEYS: Record<string, JourneyStep[]> = {
  AG001: [
    { stage: Stage.Harvested,         location: "Nashik Farm Plot A",         notes: "1.2 tonnes harvested, grade A tomatoes" },
    { stage: Stage.WarehouseReceived, location: "Nashik Cold Storage WH-01",  notes: "Temperature set to 12°C, humidity 85%" },
    { stage: Stage.InTransit,         location: "NH-60 Highway, en route to Pune", notes: "Refrigerated truck TN-09-AB-1234" },
    { stage: Stage.Delivered,         location: "Pune Wholesale Market, Sector 7", notes: "Received by M/s Fresh Traders Pvt Ltd" },
  ],
  AG002: [
    { stage: Stage.Harvested,         location: "Thanjavur Paddy Field B3",   notes: "Sona Masuri variety, 800 kg" },
    { stage: Stage.WarehouseReceived, location: "Thanjavur Grain Store GS-04", notes: "Moisture content: 14%, bagged and tagged" },
    { stage: Stage.InTransit,         location: "NH-83, Thanjavur to Chennai", notes: "Truck MH-14-XY-5678, transit time ~6 hrs" },
    { stage: Stage.Delivered,         location: "Chennai Retail Hub, Anna Nagar", notes: "Delivered to Organic Corner store" },
  ],
  AG003: [
    { stage: Stage.Harvested,         location: "Ratnagiri Alphonso Orchard",  notes: "Alphonso mangoes, first harvest 2024" },
    { stage: Stage.WarehouseReceived, location: "Ratnagiri Packing House PH-02", notes: "Sorted, graded, packed in 6kg boxes" },
    { stage: Stage.InTransit,         location: "Mumbai-Goa Highway, NH-66",   notes: "Air-cooled truck, ETA Mumbai: 4 hrs" },
    { stage: Stage.Delivered,         location: "Mumbai Exporter Hub, APMC Vashi", notes: "Ready for domestic & export dispatch" },
  ],
};

// ─── Helper: sleep ────────────────────────────────────────────────────────────
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  console.log("=".repeat(60));
  console.log("AgroChain Seed Script");
  console.log("=".repeat(60));
  console.log(`Network: ${network.name}`);

  // Load contract address from deployed.json
  let contractAddress: string;
  const deployedPath = "./deployed.json";
  if (fs.existsSync(deployedPath)) {
    const info = JSON.parse(fs.readFileSync(deployedPath, "utf-8"));
    contractAddress = info.contractAddress;
    console.log(`Using contract at: ${contractAddress}`);
  } else {
    throw new Error("deployed.json not found. Run deploy.ts first.");
  }

  const [deployer] = await ethers.getSigners();
  console.log(`Seeder wallet    : ${deployer.address}`);
  console.log("NOTE: Farmer names are illustrative/mock. Not proof of real identity.\n");

  const AgroChainFactory = await ethers.getContractFactory("AgroChain");
  const contract = AgroChainFactory.attach(contractAddress) as AgroChain;

  const txLinks: string[] = [];

  for (const batch of BATCHES) {
    console.log(`\n📦 Processing batch ${batch.batchId} – ${batch.cropName}`);

    // Check if already registered (idempotent seeding)
    const existing = await contract.getBatch(batch.batchId);
    if (existing.exists) {
      console.log(`  ⚠️  ${batch.batchId} already registered, skipping registration.`);
    } else {
      console.log(`  Registering batch...`);
      const regTx = await contract.registerBatch(
        batch.batchId,
        batch.cropName,
        batch.farmLocation,
        batch.farmerName,
        batch.harvestDate
      );
      await regTx.wait();
      console.log(`  ✅ Registered. Tx: ${regTx.hash}`);
      if (network.name === "sepolia") {
        txLinks.push(`https://sepolia.etherscan.io/tx/${regTx.hash}`);
        console.log(`     Explorer: https://sepolia.etherscan.io/tx/${regTx.hash}`);
      }
      if (network.name === "sepolia") await sleep(3000); // rate-limit protection
    }

    // Add journey events
    const steps = JOURNEYS[batch.batchId];
    const existingCount = Number(await contract.getJourneyEventCount(batch.batchId));
    console.log(`  Existing journey events: ${existingCount}`);

    for (let i = existingCount; i < steps.length; i++) {
      const step = steps[i];
      console.log(`  Adding event ${i + 1}/${steps.length}: ${Object.keys(Stage).find((k) => Stage[k as keyof typeof Stage] === step.stage)}`);
      const evTx = await contract.addJourneyEvent(
        batch.batchId,
        step.stage,
        step.location,
        step.notes,
        ZERO_HASH
      );
      await evTx.wait();
      console.log(`  ✅ Event added. Tx: ${evTx.hash}`);
      if (network.name === "sepolia") {
        txLinks.push(`https://sepolia.etherscan.io/tx/${evTx.hash}`);
        console.log(`     Explorer: https://sepolia.etherscan.io/tx/${evTx.hash}`);
        await sleep(3000); // rate-limit protection
      }
    }
  }

  console.log("\n" + "=".repeat(60));
  console.log("✅ Seeding complete!");
  if (network.name === "sepolia") {
    console.log(`\nContract: https://sepolia.etherscan.io/address/${contractAddress}`);
    console.log("\nSeed Transaction Links:");
    txLinks.forEach((link, i) => console.log(`  ${i + 1}. ${link}`));
  }
  console.log("=".repeat(60));
}

main().catch((err) => {
  console.error("❌ Seeding failed:", err);
  process.exitCode = 1;
});
