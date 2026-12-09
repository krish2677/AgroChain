/**
 * qr.ts – QR code payload encoding/decoding for AgroChain.
 *
 * QR payload design: plain batch ID (e.g. "AG001") for simplicity,
 * OR the deep-link format "agrochain://crop/AG001" handled by Expo Router.
 * The plain-ID format is also accepted so any standard QR generator works.
 *
 * Security note: The QR only IDENTIFIES a batch. The smart contract on
 * Sepolia holds the authoritative records. A QR code alone does not prove
 * authenticity.
 */

// ─── Constants ────────────────────────────────────────────────────────────────

const DEEP_LINK_PREFIX = "agrochain://crop/";
const BATCH_ID_REGEX   = /^AG[0-9]{3,}$/i;

// ─── Build QR payload ─────────────────────────────────────────────────────────

/**
 * Build the string to encode into a QR code.
 * Uses the deep-link format so the OS can open the app on scan.
 * Plain-ID scans are also accepted by parseQrPayload.
 */
export function buildQrPayload(batchId: string): string {
  const normalised = batchId.trim().toUpperCase();
  if (!BATCH_ID_REGEX.test(normalised)) {
    throw new Error(`Invalid batch ID format: "${batchId}". Expected format: AG001, AG002, etc.`);
  }
  return `${DEEP_LINK_PREFIX}${normalised}`;
}

// ─── Parse QR payload ─────────────────────────────────────────────────────────

export type QrParseResult =
  | { ok: true;  batchId: string }
  | { ok: false; error: string };

/**
 * Extract the batch ID from a scanned QR payload.
 * Accepts:
 *   - Deep-link format:  "agrochain://crop/AG001"
 *   - Plain-ID format:   "AG001"
 * Rejects malformed or unexpected content safely.
 */
export function parseQrPayload(raw: string): QrParseResult {
  if (!raw || typeof raw !== "string") {
    return { ok: false, error: "Empty or invalid QR content." };
  }

  const trimmed = raw.trim();

  // 1. Deep-link format
  if (trimmed.toLowerCase().startsWith(DEEP_LINK_PREFIX.toLowerCase())) {
    const batchId = trimmed.slice(DEEP_LINK_PREFIX.length).toUpperCase().trim();
    if (!BATCH_ID_REGEX.test(batchId)) {
      return {
        ok:    false,
        error: `QR contains an unrecognised batch ID: "${batchId}". Expected format: AG001, AG002, etc.`,
      };
    }
    return { ok: true, batchId };
  }

  // 2. Plain-ID format (e.g. just "AG001")
  const upper = trimmed.toUpperCase();
  if (BATCH_ID_REGEX.test(upper)) {
    return { ok: true, batchId: upper };
  }

  // 3. Unknown format
  return {
    ok:    false,
    error: `QR content does not appear to be an AgroChain batch: "${trimmed.slice(0, 50)}${trimmed.length > 50 ? "…" : ""}"`,
  };
}

// ─── Validate batchId string ─────────────────────────────────────────────────

export function isValidBatchId(batchId: string): boolean {
  return BATCH_ID_REGEX.test(batchId.trim().toUpperCase());
}
