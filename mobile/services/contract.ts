/**
 * contract.ts – Read-only (and write-enabled) interface to AgroChain on Sepolia.
 *
 * Reads use a public RPC endpoint so users don't need a wallet just to browse.
 * Writes go through a wallet signer (see wallet.ts).
 *
 * SECURITY: No private key is used here. The app requests wallet approval
 * for every write transaction.
 */

import { ethers, Contract } from "ethers";
import { Linking } from "react-native";

// ─── ABI (minimal – only what the app needs) ──────────────────────────────────
export const AGROCHAIN_ABI = [
  // Read
  "function getBatch(string calldata batchId) external view returns (tuple(string batchId, string cropName, string farmLocation, string farmerName, uint256 harvestDate, uint8 currentStage, address creator, bool exists))",
  "function getJourneyEvents(string calldata batchId) external view returns (tuple(string batchId, uint8 eventType, string location, uint256 timestamp, string notes, address recordedBy, bytes32 docHash)[])",
  "function getJourneyEventCount(string calldata batchId) external view returns (uint256)",
  // Write
  "function registerBatch(string calldata batchId, string calldata cropName, string calldata farmLocation, string calldata farmerName, uint256 harvestDate) external",
  "function addJourneyEvent(string calldata batchId, uint8 eventType, string calldata location, string calldata notes, bytes32 docHash) external",
  // Events
  "event BatchRegistered(string indexed batchId, string cropName, string farmLocation, string farmerName, uint256 harvestDate, address indexed creator)",
  "event JourneyEventAdded(string indexed batchId, uint8 eventType, string location, uint256 timestamp, string notes, address indexed recordedBy)",
] as const;

// ─── Types ────────────────────────────────────────────────────────────────────

export enum CropStage {
  Registered        = 0,
  Harvested         = 1,
  WarehouseReceived = 2,
  InTransit         = 3,
  Delivered         = 4,
}

export const STAGE_LABELS: Record<CropStage, string> = {
  [CropStage.Registered]:        "Registered",
  [CropStage.Harvested]:         "Harvested",
  [CropStage.WarehouseReceived]: "Warehouse Received",
  [CropStage.InTransit]:         "In Transit",
  [CropStage.Delivered]:         "Delivered",
};

export const STAGE_ICONS: Record<CropStage, string> = {
  [CropStage.Registered]:        "🌱",
  [CropStage.Harvested]:         "🌾",
  [CropStage.WarehouseReceived]: "🏭",
  [CropStage.InTransit]:         "🚛",
  [CropStage.Delivered]:         "🏪",
};

export interface CropBatch {
  batchId:      string;
  cropName:     string;
  farmLocation: string;
  farmerName:   string;
  harvestDate:  bigint;
  currentStage: CropStage;
  creator:      string;
  exists:       boolean;
}

export interface JourneyEvent {
  batchId:    string;
  eventType:  CropStage;
  location:   string;
  timestamp:  bigint;
  notes:      string;
  recordedBy: string;
  docHash:    string;
  txHash?:    string; // enriched by the app after fetching logs
  blockNumber?: number;
}

export interface ContractReadResult<T> {
  data:    T | null;
  error:   string | null;
  loading: boolean;
}

// ─── Configuration ────────────────────────────────────────────────────────────

const SEPOLIA_RPC_URL =
  process.env.EXPO_PUBLIC_SEPOLIA_RPC_URL ?? "https://rpc.sepolia.org";

const CONTRACT_ADDRESS =
  process.env.EXPO_PUBLIC_CONTRACT_ADDRESS ?? "";

const SEPOLIA_CHAIN_ID = 11155111;

// ─── Provider (read-only, public RPC) ────────────────────────────────────────

let _provider: ethers.JsonRpcProvider | null = null;

function getProvider(): ethers.JsonRpcProvider {
  if (!_provider) {
    _provider = new ethers.JsonRpcProvider(SEPOLIA_RPC_URL, {
      chainId: SEPOLIA_CHAIN_ID,
      name:    "sepolia",
    });
  }
  return _provider;
}

// ─── Contract instances ───────────────────────────────────────────────────────

function getReadContract(): Contract {
  if (!CONTRACT_ADDRESS) {
    throw new Error("EXPO_PUBLIC_CONTRACT_ADDRESS is not set. Add it to your .env file.");
  }
  return new Contract(CONTRACT_ADDRESS, AGROCHAIN_ABI, getProvider());
}

export function getWriteContract(signer: ethers.Signer): Contract {
  if (!CONTRACT_ADDRESS) {
    throw new Error("EXPO_PUBLIC_CONTRACT_ADDRESS is not set.");
  }
  return new Contract(CONTRACT_ADDRESS, AGROCHAIN_ABI, signer);
}

// ─── Retry helper (handles public RPC rate limits) ───────────────────────────

async function withRetry<T>(
  fn: () => Promise<T>,
  retries = 3,
  baseDelayMs = 1000
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      // Rate limit or network transient
      if (msg.includes("429") || msg.includes("Too Many Requests") || msg.includes("timeout")) {
        const delay = baseDelayMs * Math.pow(2, attempt);
        console.warn(`[contract] Retry ${attempt + 1}/${retries} after ${delay}ms – ${msg}`);
        await new Promise((r) => setTimeout(r, delay));
      } else {
        throw err; // Non-retryable error
      }
    }
  }
  throw lastErr;
}

// ─── Read: getBatch ───────────────────────────────────────────────────────────

export async function fetchBatch(batchId: string): Promise<CropBatch | null> {
  const trimmed = batchId.trim().toUpperCase();
  if (!trimmed) return null;

  const contract = getReadContract();

  const raw = await withRetry(() => contract.getBatch(trimmed));

  if (!raw.exists) return null;

  return {
    batchId:      raw.batchId,
    cropName:     raw.cropName,
    farmLocation: raw.farmLocation,
    farmerName:   raw.farmerName,
    harvestDate:  BigInt(raw.harvestDate),
    currentStage: Number(raw.currentStage) as CropStage,
    creator:      raw.creator,
    exists:       raw.exists,
  };
}

// ─── Read: getJourneyEvents ───────────────────────────────────────────────────

export async function fetchJourneyEvents(batchId: string): Promise<JourneyEvent[]> {
  const trimmed = batchId.trim().toUpperCase();
  if (!trimmed) return [];

  const contract = getReadContract();

  const raw = await withRetry(() => contract.getJourneyEvents(trimmed));

  return raw.map((e: {
    batchId: string;
    eventType: number;
    location: string;
    timestamp: bigint;
    notes: string;
    recordedBy: string;
    docHash: string;
  }) => ({
    batchId:    e.batchId,
    eventType:  Number(e.eventType) as CropStage,
    location:   e.location,
    timestamp:  BigInt(e.timestamp),
    notes:      e.notes,
    recordedBy: e.recordedBy,
    docHash:    e.docHash,
  }));
}

// ─── Read: enrich events with tx hashes (from logs) ──────────────────────────

export async function fetchJourneyEventsWithTxHashes(
  batchId: string
): Promise<JourneyEvent[]> {
  const events = await fetchJourneyEvents(batchId);
  if (events.length === 0) return events;

  try {
    const contract = getReadContract();
    const filter   = contract.filters.JourneyEventAdded(batchId);
    const logs     = await withRetry(() =>
      contract.queryFilter(filter, -10_000) // last 10k blocks
    );

    // Map by index: the i-th log corresponds to the i-th event
    return events.map((ev, i) => ({
      ...ev,
      txHash:      logs[i]?.transactionHash ?? undefined,
      blockNumber: logs[i]?.blockNumber ?? undefined,
    }));
  } catch (err) {
    console.warn("[contract] Could not enrich events with tx hashes:", err);
    return events; // Return without tx hashes if logs fail
  }
}

// ─── Write: registerBatch ─────────────────────────────────────────────────────

export interface TxState {
  status:  "idle" | "awaiting_approval" | "pending" | "confirmed" | "failed" | "rejected";
  txHash?: string;
  error?:  string;
}

export async function registerBatch(
  signer:       ethers.Signer,
  batchId:      string,
  cropName:     string,
  farmLocation: string,
  farmerName:   string,
  harvestDate:  number,
  onStateChange: (state: TxState) => void
): Promise<void> {
  const contract = getWriteContract(signer);
  onStateChange({ status: "awaiting_approval" });

  try {
    // Automatically switch to MetaMask so user sees the transaction confirmation prompt
    Linking.openURL("metamask://").catch(() => {});

    const tx = await contract.registerBatch(
      batchId, cropName, farmLocation, farmerName, harvestDate
    );
    onStateChange({ status: "pending", txHash: tx.hash });

    const receipt = await tx.wait();

    if (receipt?.status === 1) {
      onStateChange({ status: "confirmed", txHash: tx.hash });
    } else {
      onStateChange({ status: "failed", txHash: tx.hash, error: "Transaction reverted on Sepolia." });
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("user rejected") || msg.includes("ACTION_REJECTED") || msg.includes("rejected")) {
      onStateChange({ status: "rejected", error: "Transaction was rejected in MetaMask." });
    } else if (msg.toLowerCase().includes("insufficient funds")) {
      onStateChange({ status: "failed", error: "Insufficient SepoliaETH: You need testnet ETH to pay blockchain gas. Use a Sepolia faucet to get free testnet ETH." });
    } else if (msg.includes("batch ID already registered")) {
      onStateChange({ status: "failed", error: `Batch ID "${batchId}" is already registered on Sepolia. Please choose another ID (e.g. AG005).` });
    } else {
      onStateChange({ status: "failed", error: msg });
    }
  }
}

// ─── Write: addJourneyEvent ────────────────────────────────────────────────────

export async function addJourneyEvent(
  signer:    ethers.Signer,
  batchId:   string,
  eventType: CropStage,
  location:  string,
  notes:     string,
  onStateChange: (state: TxState) => void
): Promise<void> {
  const contract  = getWriteContract(signer);
  const zeroHash  = ethers.zeroPadBytes("0x", 32);

  onStateChange({ status: "awaiting_approval" });

  try {
    // Automatically switch to MetaMask so user sees the confirmation prompt
    Linking.openURL("metamask://").catch(() => {});

    const tx = await contract.addJourneyEvent(
      batchId, eventType, location, notes, zeroHash
    );
    onStateChange({ status: "pending", txHash: tx.hash });

    const receipt = await tx.wait();

    if (receipt?.status === 1) {
      onStateChange({ status: "confirmed", txHash: tx.hash });
    } else {
      onStateChange({ status: "failed", txHash: tx.hash, error: "Transaction reverted on Sepolia." });
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("user rejected") || msg.includes("ACTION_REJECTED") || msg.includes("rejected")) {
      onStateChange({ status: "rejected", error: "Transaction was rejected in MetaMask." });
    } else if (msg.toLowerCase().includes("insufficient funds")) {
      onStateChange({ status: "failed", error: "Insufficient SepoliaETH: You need testnet ETH to pay blockchain gas." });
    } else if (msg.includes("not authorised")) {
      onStateChange({ status: "failed", error: "Not authorized: Only the batch creator or contract owner can record journey events." });
    } else {
      onStateChange({ status: "failed", error: msg });
    }
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

export const CONTRACT_ADDRESS_PUBLIC = CONTRACT_ADDRESS;

export function getSepoliaExplorerUrl(type: "tx" | "address", value: string): string {
  return `https://sepolia.etherscan.io/${type}/${value}`;
}

export function formatTimestamp(ts: bigint): string {
  if (!ts || ts === 0n) return "Unknown";
  const d = new Date(Number(ts) * 1000);
  return d.toLocaleDateString("en-IN", {
    day:   "2-digit",
    month: "short",
    year:  "numeric",
    hour:  "2-digit",
    minute: "2-digit",
  });
}
