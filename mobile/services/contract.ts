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
  process.env.EXPO_PUBLIC_SEPOLIA_RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com";

const CONTRACT_ADDRESS =
  process.env.EXPO_PUBLIC_CONTRACT_ADDRESS ?? "";

/** Optional: block the contract was deployed at. Bounds the tx-hash log search. */
const DEPLOY_BLOCK = Number(process.env.EXPO_PUBLIC_DEPLOY_BLOCK ?? "0") || 0;

const SEPOLIA_CHAIN_ID = 11155111;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// ─── Provider (read-only, public RPC) ────────────────────────────────────────

let _provider: ethers.JsonRpcProvider | null = null;

export function getProvider(): ethers.JsonRpcProvider {
  if (!_provider) {
    // staticNetwork: skip the eth_chainId probe ethers otherwise repeats on every failure.
    _provider = new ethers.JsonRpcProvider(
      SEPOLIA_RPC_URL,
      { chainId: SEPOLIA_CHAIN_ID, name: "sepolia" },
      { staticNetwork: true }
    );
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

// ─── Retry helper (handles public RPC rate limits and flaky responses) ───────

function isTransientRpcError(err: unknown): boolean {
  const e = err as { code?: string; message?: string; shortMessage?: string };
  // A contract revert is a real answer, never retry it.
  if (e?.code === "CALL_EXCEPTION" || e?.code === "ACTION_REJECTED") return false;
  const msg = `${e?.code ?? ""} ${e?.shortMessage ?? ""} ${e?.message ?? ""}`;
  return /429|Too Many Requests|timeout|TIMEOUT|coalesce|SERVER_ERROR|NETWORK_ERROR|ECONNRESET|Failed to fetch|Network request failed|502|503|504/i.test(msg);
}

async function withRetry<T>(
  fn: () => Promise<T>,
  retries = 4,
  baseDelayMs = 800
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastErr = err;
      if (!isTransientRpcError(err)) throw err;
      const delay = baseDelayMs * Math.pow(2, attempt);
      console.warn(`[contract] Retry ${attempt + 1}/${retries} after ${delay}ms`);
      await sleep(delay);
    }
  }
  throw lastErr;
}

// ─── Batch ID helpers ─────────────────────────────────────────────────────────

const BATCH_ID_FORMAT = /^AG[0-9]{3,}$/;

export function formatBatchId(n: number): string {
  return `AG${String(n).padStart(3, "0")}`;
}

/** Next unused sequential ID given the IDs already on-chain (e.g. AG001..AG007 → AG008). */
export function nextBatchId(existingIds: string[]): string {
  const max = existingIds.reduce((m, id) => {
    const n = BATCH_ID_FORMAT.test(id) ? parseInt(id.slice(2), 10) : 0;
    return Math.max(m, n);
  }, 0);
  return formatBatchId(max + 1);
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

// ─── Read: list batches straight from the chain (no local storage) ───────────

const DISCOVERY_CHUNK = 8;
const DISCOVERY_MAX   = 400;

/**
 * Lists every registered batch by probing AG001, AG002, … on-chain.
 * Probes in chunks of 8 and stops at the first chunk with no registered batch,
 * so gaps of fewer than 8 consecutive IDs are tolerated.
 * (The public RPC rejects wide eth_getLogs ranges, so event scanning is not
 * reliable enough to build the list from.)
 */
export async function discoverBatches(): Promise<CropBatch[]> {
  const found: CropBatch[] = [];
  for (let start = 1; start <= DISCOVERY_MAX; start += DISCOVERY_CHUNK) {
    const ids = Array.from({ length: DISCOVERY_CHUNK }, (_, i) => formatBatchId(start + i));
    const results = await Promise.all(ids.map((id) => fetchBatch(id)));
    const hits = results.filter((b): b is CropBatch => b !== null);
    if (hits.length === 0) break;
    found.push(...hits);
  }
  return found;
}

/**
 * Polls until a just-registered batch is visible to our RPC. A public RPC is
 * often several nodes behind a load balancer, so the first read after a
 * confirmation can still come from a block that predates it.
 */
export async function waitForBatch(batchId: string, timeoutMs = 30_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if (await fetchBatch(batchId)) return true;
    } catch {
      // transient RPC failure: keep polling
    }
    await sleep(2000);
  }
  return false;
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

const LOG_CHUNK         = 10_000; // widest range the public RPC answers reliably
const LOG_MAX_CHUNKS    = 60;
const LOG_CONCURRENCY   = 3;
const LOG_FALLBACK_SPAN = 100_000; // when EXPO_PUBLIC_DEPLOY_BLOCK is not set

const eventKey = (eventType: number, timestamp: bigint, location: string) =>
  `${eventType}|${timestamp.toString()}|${location}`;

/**
 * Attaches the Sepolia tx hash to each journey event. Best effort: logs are
 * matched to events by their content (stage, timestamp, location), never by
 * position, so a link is either correct or absent.
 */
export async function fetchJourneyEventsWithTxHashes(
  batchId: string
): Promise<JourneyEvent[]> {
  return attachTxHashes(batchId, await fetchJourneyEvents(batchId));
}

/**
 * Same as above for events you already loaded. The search can take several
 * seconds on a flaky public RPC, so screens should show `events` first and
 * apply this result when it arrives.
 */
export async function attachTxHashes(
  batchId: string,
  events:  JourneyEvent[]
): Promise<JourneyEvent[]> {
  if (events.length === 0) return events;

  const normalised = batchId.trim().toUpperCase();
  const byKey = new Map<string, { txHash: string; blockNumber: number }>();
  const wanted = new Set(events.map((e) => eventKey(e.eventType, e.timestamp, e.location)));

  try {
    const contract = getReadContract();
    const filter   = contract.filters.JourneyEventAdded(normalised);
    const head     = await withRetry(() => getProvider().getBlockNumber());
    const floor    = DEPLOY_BLOCK > 0 ? DEPLOY_BLOCK : Math.max(0, head - LOG_FALLBACK_SPAN);

    // Newest → oldest, so recent events resolve first.
    const ranges: Array<[number, number]> = [];
    for (let to = head, i = 0; to >= floor && i < LOG_MAX_CHUNKS; to -= LOG_CHUNK, i++) {
      ranges.push([Math.max(floor, to - LOG_CHUNK + 1), to]);
    }

    let cursor = 0;
    const worker = async () => {
      while (cursor < ranges.length && byKey.size < wanted.size) {
        const [from, to] = ranges[cursor++];
        try {
          const logs = await withRetry(() => contract.queryFilter(filter, from, to), 3);
          for (const log of logs) {
            const a = (log as ethers.EventLog).args;
            if (!a) continue;
            byKey.set(eventKey(Number(a.eventType), BigInt(a.timestamp), a.location), {
              txHash:      log.transactionHash,
              blockNumber: log.blockNumber,
            });
          }
        } catch {
          // A failed chunk only means some links stay hidden.
        }
      }
    };
    await Promise.all(Array.from({ length: LOG_CONCURRENCY }, worker));
  } catch (err) {
    console.warn("[contract] Could not enrich events with tx hashes:", err);
  }

  return events.map((ev) => {
    const hit = byKey.get(eventKey(ev.eventType, ev.timestamp, ev.location));
    return hit ? { ...ev, txHash: hit.txHash, blockNumber: hit.blockNumber } : ev;
  });
}

// ─── Write helpers ────────────────────────────────────────────────────────────

export interface TxState {
  status:  "idle" | "awaiting_approval" | "pending" | "confirmed" | "failed" | "rejected";
  txHash?: string;
  error?:  string;
}

const CONFIRM_TIMEOUT_MS = 180_000;

function isUserRejection(err: unknown): boolean {
  const e = err as {
    code?: string | number;
    message?: string;
    info?: { error?: { code?: number } };
    error?: { code?: number };
  };
  return (
    e?.code === "ACTION_REJECTED" ||
    e?.code === 4001 ||
    e?.info?.error?.code === 4001 ||
    e?.error?.code === 4001 ||
    /user (rejected|denied|cancell?ed)|rejected the request/i.test(e?.message ?? "")
  );
}

function explainTxError(err: unknown, batchId: string): string {
  const e = err as { reason?: string; shortMessage?: string; message?: string };
  const raw = `${e?.reason ?? ""} ${e?.shortMessage ?? ""} ${e?.message ?? ""}`;

  if (/insufficient funds|INSUFFICIENT_FUNDS/i.test(raw)) {
    return "Insufficient SepoliaETH: your wallet needs testnet ETH to pay gas. Use a Sepolia faucet to get free SepoliaETH.";
  }
  if (/already registered/i.test(raw)) {
    return `Batch ID "${batchId}" is already registered on Sepolia. Choose another ID.`;
  }
  if (/not authori[sz]ed/i.test(raw)) {
    return "Not authorized: only the batch creator, the contract owner, or an authorized recorder can add journey events.";
  }
  if (/batch not found/i.test(raw)) {
    return `Batch "${batchId}" does not exist on-chain yet. Register it first.`;
  }
  if (/request expired|expired/i.test(raw)) {
    return "MetaMask did not respond in time. Open MetaMask, check for a pending request, and try again.";
  }
  const reason = (e?.reason ?? "").replace(/^AgroChain:\s*/i, "").trim();
  if (reason) return reason.charAt(0).toUpperCase() + reason.slice(1);
  if (isTransientRpcError(err)) {
    return "Could not reach the Sepolia RPC. Check your connection and try again.";
  }
  const msg = (e?.shortMessage ?? e?.message ?? String(err)).trim();
  return msg.length > 220 ? `${msg.slice(0, 220)}…` : msg;
}

async function waitForReceipt(txHash: string): Promise<ethers.TransactionReceipt | null> {
  const deadline = Date.now() + CONFIRM_TIMEOUT_MS;
  while (Date.now() < deadline) {
    try {
      const receipt = await getProvider().getTransactionReceipt(txHash);
      if (receipt) return receipt;
    } catch {
      // transient RPC failure: keep polling
    }
    await sleep(4000);
  }
  return null;
}

/**
 * Shared write path for registerBatch / addJourneyEvent:
 *   1. Pre-flight on the public RPC (simulates the call as the wallet address),
 *      so reverts such as "already registered" show up before MetaMask opens.
 *   2. Sends through the wallet (MetaMask approval required).
 *   3. Waits for the receipt on the public RPC, not through the wallet session.
 */
async function submitWrite(
  signer:        ethers.Signer,
  method:        "registerBatch" | "addJourneyEvent",
  args:          unknown[],
  batchId:       string,
  onStateChange: (state: TxState) => void
): Promise<void> {
  onStateChange({ status: "awaiting_approval" });

  try {
    const from = await signer.getAddress();

    // 1. Pre-flight
    const read = getReadContract();
    const gas  = await withRetry(() => read[method].estimateGas(...args, { from }));
    const balance = await withRetry(() => getProvider().getBalance(from));
    if (balance === 0n) throw new Error("INSUFFICIENT_FUNDS");

    // 2. Ask the wallet to sign + send.
    //    `signer.sendTransaction` is avoided on purpose: after the wallet answers it
    //    polls getBlockNumber/getTransaction through the wallet session, and when
    //    those reads fail the tx is either never sent or the app waits forever even
    //    though the wallet already broadcast it. We only need the hash.
    const txRequest = {
      to:       CONTRACT_ADDRESS,
      data:     getWriteContract(signer).interface.encodeFunctionData(method, args),
      gasLimit: (gas * 12n) / 10n,
    };
    const send = (signer as ethers.JsonRpcSigner).sendUncheckedTransaction
      ? (signer as ethers.JsonRpcSigner).sendUncheckedTransaction(txRequest)
      : signer.sendTransaction(txRequest).then((t) => t.hash);
    send.catch(() => {});    // surfaced by the await below
    await sleep(500);        // let the request reach the wallet before switching apps
    openMetaMask();
    const txHash = await send;
    onStateChange({ status: "pending", txHash });

    // 3. Confirmation (read from our own RPC)
    const receipt = await waitForReceipt(txHash);
    if (!receipt) {
      onStateChange({
        status: "failed",
        txHash,
        error:  "Not confirmed after 3 minutes. It may still confirm: check the transaction on Etherscan.",
      });
    } else if (receipt.status === 1) {
      onStateChange({ status: "confirmed", txHash });
    } else {
      onStateChange({ status: "failed", txHash, error: "Transaction reverted on Sepolia." });
    }
  } catch (err: unknown) {
    if (isUserRejection(err)) {
      onStateChange({ status: "rejected", error: "Transaction was rejected in MetaMask." });
    } else {
      onStateChange({ status: "failed", error: explainTxError(err, batchId) });
    }
  }
}

function openMetaMask(): void {
  Linking.openURL("metamask://").catch(() => {});
}

// ─── Write: registerBatch ─────────────────────────────────────────────────────

export async function registerBatch(
  signer:       ethers.Signer,
  batchId:      string,
  cropName:     string,
  farmLocation: string,
  farmerName:   string,
  harvestDate:  number,
  onStateChange: (state: TxState) => void
): Promise<void> {
  await submitWrite(
    signer,
    "registerBatch",
    [batchId, cropName, farmLocation, farmerName, harvestDate],
    batchId,
    onStateChange
  );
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
  const zeroHash = ethers.zeroPadBytes("0x", 32);
  await submitWrite(
    signer,
    "addJourneyEvent",
    [batchId, eventType, location, notes, zeroHash],
    batchId,
    onStateChange
  );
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
