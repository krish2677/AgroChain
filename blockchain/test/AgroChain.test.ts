import { expect } from "chai";
import { ethers } from "hardhat";
import { AgroChain } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

// Stage enum mirror (must match contract)
const Stage = {
  Registered: 0,
  Harvested: 1,
  WarehouseReceived: 2,
  InTransit: 3,
  Delivered: 4,
} as const;

const ZERO_HASH = ethers.zeroPadBytes("0x", 32); // bytes32(0)

describe("AgroChain", function () {
  let agroChain: AgroChain;
  let owner: SignerWithAddress;
  let farmer: SignerWithAddress;
  let warehouse: SignerWithAddress;
  let stranger: SignerWithAddress;

  // Sample batch data
  const batch1 = {
    batchId: "AG001",
    cropName: "Tomatoes",
    farmLocation: "Nashik, Maharashtra",
    farmerName: "Ramesh Patil (mock)",
    harvestDate: 1700000000n,
  };

  const batch2 = {
    batchId: "AG002",
    cropName: "Rice",
    farmLocation: "Thanjavur, Tamil Nadu",
    farmerName: "Suresh Kumar (mock)",
    harvestDate: 1700100000n,
  };

  beforeEach(async function () {
    [owner, farmer, warehouse, stranger] = await ethers.getSigners();

    const AgroChainFactory = await ethers.getContractFactory("AgroChain");
    agroChain = (await AgroChainFactory.deploy()) as AgroChain;
    await agroChain.waitForDeployment();
  });

  // ───────────────────────────────────────────────────────────
  // 1. Successful registration
  // ───────────────────────────────────────────────────────────
  describe("registerBatch", function () {
    it("should register a new batch and emit BatchRegistered event", async function () {
      await expect(
        agroChain.connect(farmer).registerBatch(
          batch1.batchId,
          batch1.cropName,
          batch1.farmLocation,
          batch1.farmerName,
          batch1.harvestDate
        )
      )
        .to.emit(agroChain, "BatchRegistered")
        .withArgs(
          batch1.batchId,
          batch1.cropName,
          batch1.farmLocation,
          batch1.farmerName,
          batch1.harvestDate,
          farmer.address
        );
    });

    it("should store batch data correctly", async function () {
      await agroChain
        .connect(farmer)
        .registerBatch(
          batch1.batchId,
          batch1.cropName,
          batch1.farmLocation,
          batch1.farmerName,
          batch1.harvestDate
        );

      const stored = await agroChain.getBatch(batch1.batchId);
      expect(stored.batchId).to.equal(batch1.batchId);
      expect(stored.cropName).to.equal(batch1.cropName);
      expect(stored.farmLocation).to.equal(batch1.farmLocation);
      expect(stored.farmerName).to.equal(batch1.farmerName);
      expect(stored.harvestDate).to.equal(batch1.harvestDate);
      expect(stored.currentStage).to.equal(Stage.Registered);
      expect(stored.creator).to.equal(farmer.address);
      expect(stored.exists).to.equal(true);
    });

    it("should reject empty batchId", async function () {
      await expect(
        agroChain.registerBatch("", "Tomatoes", "Location", "Farmer", 0)
      ).to.be.revertedWith("AgroChain: batchId cannot be empty");
    });

    it("should reject empty cropName", async function () {
      await expect(
        agroChain.registerBatch("AG001", "", "Location", "Farmer", 0)
      ).to.be.revertedWith("AgroChain: cropName cannot be empty");
    });

    // ── Duplicate ID rejection ──────────────────────────────
    it("should revert on duplicate batch ID", async function () {
      await agroChain.registerBatch(
        batch1.batchId,
        batch1.cropName,
        batch1.farmLocation,
        batch1.farmerName,
        batch1.harvestDate
      );

      await expect(
        agroChain.registerBatch(
          batch1.batchId, // same ID
          "Different Crop",
          "Other Location",
          "Other Farmer",
          0
        )
      ).to.be.revertedWith("AgroChain: batch ID already registered");
    });

    it("should allow multiple DIFFERENT batch IDs", async function () {
      await agroChain.registerBatch(
        batch1.batchId, batch1.cropName, batch1.farmLocation, batch1.farmerName, batch1.harvestDate
      );
      await agroChain.registerBatch(
        batch2.batchId, batch2.cropName, batch2.farmLocation, batch2.farmerName, batch2.harvestDate
      );

      const b1 = await agroChain.getBatch(batch1.batchId);
      const b2 = await agroChain.getBatch(batch2.batchId);
      expect(b1.exists).to.equal(true);
      expect(b2.exists).to.equal(true);
    });
  });

  // ───────────────────────────────────────────────────────────
  // 2. Reading unknown batches
  // ───────────────────────────────────────────────────────────
  describe("getBatch – unknown ID", function () {
    it("should return exists=false for an unknown batch ID", async function () {
      const result = await agroChain.getBatch("AG999");
      expect(result.exists).to.equal(false);
    });

    it("should return empty journey array for unknown batch ID", async function () {
      const events = await agroChain.getJourneyEvents("AG999");
      expect(events.length).to.equal(0);
    });
  });

  // ───────────────────────────────────────────────────────────
  // 3. Journey event appending, ordering, stage updates
  // ───────────────────────────────────────────────────────────
  describe("addJourneyEvent", function () {
    beforeEach(async function () {
      // Register a batch as the farmer
      await agroChain
        .connect(farmer)
        .registerBatch(
          batch1.batchId,
          batch1.cropName,
          batch1.farmLocation,
          batch1.farmerName,
          batch1.harvestDate
        );
    });

    it("should append a Harvested event and emit JourneyEventAdded", async function () {
      await expect(
        agroChain
          .connect(farmer)
          .addJourneyEvent(
            batch1.batchId,
            Stage.Harvested,
            "Nashik Farm",
            "First harvest",
            ZERO_HASH
          )
      ).to.emit(agroChain, "JourneyEventAdded");
    });

    it("should update currentStage after each event", async function () {
      await agroChain
        .connect(farmer)
        .addJourneyEvent(batch1.batchId, Stage.Harvested, "Farm", "Harvest", ZERO_HASH);
      let b = await agroChain.getBatch(batch1.batchId);
      expect(b.currentStage).to.equal(Stage.Harvested);

      // Authorise warehouse
      await agroChain.connect(owner).authorizeRecorder(warehouse.address);

      await agroChain
        .connect(warehouse)
        .addJourneyEvent(batch1.batchId, Stage.WarehouseReceived, "Mumbai WH", "Received", ZERO_HASH);
      b = await agroChain.getBatch(batch1.batchId);
      expect(b.currentStage).to.equal(Stage.WarehouseReceived);

      await agroChain
        .connect(warehouse)
        .addJourneyEvent(batch1.batchId, Stage.InTransit, "Highway NH3", "Loaded truck", ZERO_HASH);
      b = await agroChain.getBatch(batch1.batchId);
      expect(b.currentStage).to.equal(Stage.InTransit);

      await agroChain
        .connect(warehouse)
        .addJourneyEvent(batch1.batchId, Stage.Delivered, "Delhi Market", "Delivered", ZERO_HASH);
      b = await agroChain.getBatch(batch1.batchId);
      expect(b.currentStage).to.equal(Stage.Delivered);
    });

    it("should preserve insertion order of events", async function () {
      await agroChain.connect(farmer).addJourneyEvent(batch1.batchId, Stage.Harvested,        "Farm",       "Event 1", ZERO_HASH);
      await agroChain.connect(owner).addJourneyEvent(batch1.batchId,  Stage.WarehouseReceived, "Warehouse",  "Event 2", ZERO_HASH);
      await agroChain.connect(owner).addJourneyEvent(batch1.batchId,  Stage.InTransit,         "Road",       "Event 3", ZERO_HASH);

      const events = await agroChain.getJourneyEvents(batch1.batchId);
      expect(events.length).to.equal(3);
      expect(events[0].eventType).to.equal(Stage.Harvested);
      expect(events[1].eventType).to.equal(Stage.WarehouseReceived);
      expect(events[2].eventType).to.equal(Stage.InTransit);
    });

    it("should return correct event count", async function () {
      expect(await agroChain.getJourneyEventCount(batch1.batchId)).to.equal(0n);

      await agroChain.connect(farmer).addJourneyEvent(batch1.batchId, Stage.Harvested, "Farm", "", ZERO_HASH);
      expect(await agroChain.getJourneyEventCount(batch1.batchId)).to.equal(1n);

      await agroChain.connect(owner).addJourneyEvent(batch1.batchId, Stage.Delivered, "Market", "", ZERO_HASH);
      expect(await agroChain.getJourneyEventCount(batch1.batchId)).to.equal(2n);
    });

    it("should record the caller's address in each event", async function () {
      await agroChain
        .connect(farmer)
        .addJourneyEvent(batch1.batchId, Stage.Harvested, "Farm", "By farmer", ZERO_HASH);

      const events = await agroChain.getJourneyEvents(batch1.batchId);
      expect(events[0].recordedBy).to.equal(farmer.address);
    });

    it("should store optional docHash correctly", async function () {
      const hash = ethers.keccak256(ethers.toUtf8Bytes("document-content"));
      await agroChain
        .connect(farmer)
        .addJourneyEvent(batch1.batchId, Stage.Harvested, "Farm", "With doc", hash);

      const events = await agroChain.getJourneyEvents(batch1.batchId);
      expect(events[0].docHash).to.equal(hash);
    });

    it("should revert when adding event to non-existent batch", async function () {
      await expect(
        agroChain.connect(owner).addJourneyEvent("AG999", Stage.Harvested, "Anywhere", "", ZERO_HASH)
      ).to.be.revertedWith("AgroChain: batch not found");
    });

    it("should revert for empty location", async function () {
      await expect(
        agroChain.connect(farmer).addJourneyEvent(batch1.batchId, Stage.Harvested, "", "", ZERO_HASH)
      ).to.be.revertedWith("AgroChain: location cannot be empty");
    });
  });

  // ───────────────────────────────────────────────────────────
  // 4. Authorisation / access control
  // ───────────────────────────────────────────────────────────
  describe("access control", function () {
    beforeEach(async function () {
      await agroChain
        .connect(farmer)
        .registerBatch(
          batch1.batchId,
          batch1.cropName,
          batch1.farmLocation,
          batch1.farmerName,
          batch1.harvestDate
        );
    });

    // ── Unauthorised recorder rejection ────────────────────
    it("should reject an unauthorised address from adding events", async function () {
      await expect(
        agroChain
          .connect(stranger)
          .addJourneyEvent(batch1.batchId, Stage.Harvested, "Farm", "", ZERO_HASH)
      ).to.be.revertedWith("AgroChain: caller not authorised to add events");
    });

    it("should allow the batch creator to add events", async function () {
      await expect(
        agroChain
          .connect(farmer)
          .addJourneyEvent(batch1.batchId, Stage.Harvested, "Farm", "", ZERO_HASH)
      ).to.not.be.reverted;
    });

    it("should allow the contract owner to add events to any batch", async function () {
      await expect(
        agroChain
          .connect(owner)
          .addJourneyEvent(batch1.batchId, Stage.Harvested, "Farm", "", ZERO_HASH)
      ).to.not.be.reverted;
    });

    it("should allow authorised recorders to add events", async function () {
      await agroChain.connect(owner).authorizeRecorder(warehouse.address);
      await expect(
        agroChain
          .connect(warehouse)
          .addJourneyEvent(batch1.batchId, Stage.WarehouseReceived, "Warehouse", "", ZERO_HASH)
      ).to.not.be.reverted;
    });

    it("should block a revoked recorder", async function () {
      await agroChain.connect(owner).authorizeRecorder(warehouse.address);
      await agroChain.connect(owner).revokeRecorder(warehouse.address);

      await expect(
        agroChain
          .connect(warehouse)
          .addJourneyEvent(batch1.batchId, Stage.WarehouseReceived, "Warehouse", "", ZERO_HASH)
      ).to.be.revertedWith("AgroChain: caller not authorised to add events");
    });

    it("should only allow owner to authorise recorders", async function () {
      await expect(
        agroChain.connect(stranger).authorizeRecorder(warehouse.address)
      ).to.be.revertedWith("AgroChain: caller is not the owner");
    });
  });

  // ───────────────────────────────────────────────────────────
  // 5. No edit / delete path exists
  // ───────────────────────────────────────────────────────────
  describe("append-only guarantee", function () {
    /** ethers v6: interface.fragments is the canonical list of all ABI entries */
    function getFunctionNames(): string[] {
      return agroChain.interface.fragments
        .filter((f) => f.type === "function")
        .map((f) => (f as { name: string }).name);
    }

    it("should have no editBatch function", function () {
      const fnNames = getFunctionNames();
      expect(fnNames).to.not.include("editBatch");
      expect(fnNames).to.not.include("updateBatch");
      expect(fnNames).to.not.include("deleteBatch");
    });

    it("should have no deleteJourneyEvent function", function () {
      const fnNames = getFunctionNames();
      expect(fnNames).to.not.include("deleteJourneyEvent");
      expect(fnNames).to.not.include("removeJourneyEvent");
      expect(fnNames).to.not.include("editJourneyEvent");
      expect(fnNames).to.not.include("updateJourneyEvent");
      // Confirm expected functions DO exist
      expect(fnNames).to.include("addJourneyEvent");
      expect(fnNames).to.include("getJourneyEvents");
    });

    it("should accumulate events immutably: 4 events → 4 events returned", async function () {
      await agroChain
        .connect(farmer)
        .registerBatch(
          batch1.batchId, batch1.cropName, batch1.farmLocation, batch1.farmerName, batch1.harvestDate
        );

      const stages = [Stage.Harvested, Stage.WarehouseReceived, Stage.InTransit, Stage.Delivered];
      const locations = ["Farm", "Warehouse", "In Transit", "Retailer"];

      for (let i = 0; i < stages.length; i++) {
        await agroChain
          .connect(owner)
          .addJourneyEvent(batch1.batchId, stages[i], locations[i], `Step ${i + 1}`, ZERO_HASH);
      }

      const events = await agroChain.getJourneyEvents(batch1.batchId);
      expect(events.length).to.equal(4);

      // Verify all events intact in order
      for (let i = 0; i < stages.length; i++) {
        expect(events[i].eventType).to.equal(stages[i]);
        expect(events[i].location).to.equal(locations[i]);
      }
    });
  });

  // ───────────────────────────────────────────────────────────
  // 6. Emitted events
  // ───────────────────────────────────────────────────────────
  describe("emitted events", function () {
    it("BatchRegistered has correct indexed fields", async function () {
      const tx = await agroChain.registerBatch(
        batch1.batchId, batch1.cropName, batch1.farmLocation, batch1.farmerName, batch1.harvestDate
      );
      const receipt = await tx.wait();
      expect(receipt).to.not.be.null;

      await expect(tx)
        .to.emit(agroChain, "BatchRegistered")
        .withArgs(
          batch1.batchId,
          batch1.cropName,
          batch1.farmLocation,
          batch1.farmerName,
          batch1.harvestDate,
          owner.address
        );
    });

    it("JourneyEventAdded emits the correct batchId and stage", async function () {
      await agroChain.registerBatch(
        batch1.batchId, batch1.cropName, batch1.farmLocation, batch1.farmerName, batch1.harvestDate
      );

      const tx = await agroChain.addJourneyEvent(
        batch1.batchId, Stage.Harvested, "Farm", "Notes", ZERO_HASH
      );

      await expect(tx)
        .to.emit(agroChain, "JourneyEventAdded")
        .withArgs(
          batch1.batchId,
          Stage.Harvested,
          "Farm",
          (v: bigint) => v > 0n, // block.timestamp – any positive value
          "Notes",
          owner.address
        );
    });
  });
});
