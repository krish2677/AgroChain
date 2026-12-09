/**
 * wallet.ts – WalletConnect / MetaMask Mobile integration for AgroChain.
 *
 * SECURITY: This file never stores or accesses a private key.
 * All signing happens inside MetaMask Mobile; we only receive the signed result.
 *
 * The app requests wallet approval for EVERY write transaction and waits for
 * on-chain confirmation before updating state.
 *
 * Connection state lives here (module scope) so every screen sees the same
 * wallet. Screens read it with `useWallet()` (see useWallet.ts) or call
 * `requireSigner()` before a write, which connects on demand.
 */

import { ethers, BrowserProvider } from "ethers";
import { Linking } from "react-native";
import { getPlatformProvider } from "./walletProvider";

// ─── Types ────────────────────────────────────────────────────────────────────

export type WalletStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "wrong_network"
  | "error";

export interface WalletState {
  status:    WalletStatus;
  address?:  string;
  chainId?:  number;
  signer?:   ethers.Signer;
  error?:    string;
}

type Listener = (state: WalletState) => void;

// ─── Constants ────────────────────────────────────────────────────────────────

export const SEPOLIA_CHAIN_ID = 11155111;
export const SEPOLIA_CHAIN_HEX = "0xaa36a7";

const WC_PROJECT_ID =
  process.env.EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID ?? "";

const SEPOLIA_RPC_URL =
  process.env.EXPO_PUBLIC_SEPOLIA_RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com";

// ─── Module state ─────────────────────────────────────────────────────────────

let _state: WalletState = { status: "disconnected" };
const _listeners = new Set<Listener>();

let _provider: any = null;          // EIP-1193 provider (WalletConnect on native)
let _boundProvider: any = null;     // provider we have attached event handlers to
let _connecting: Promise<WalletState> | null = null;

function publish(next: WalletState, extra?: Listener): WalletState {
  _state = next;
  _listeners.forEach((l) => l(next));
  extra?.(next);
  return next;
}

export function getWalletState(): WalletState {
  return _state;
}

export function subscribeWallet(listener: Listener): () => void {
  _listeners.add(listener);
  return () => { _listeners.delete(listener); };
}

// ─── Provider helpers ─────────────────────────────────────────────────────────

function parseChainId(raw: unknown): number {
  if (typeof raw === "string") {
    return raw.startsWith("0x") ? parseInt(raw, 16) : parseInt(raw, 10);
  }
  return Number(raw ?? 0);
}

function readAccounts(p: any): string[] {
  if (Array.isArray(p?.accounts) && p.accounts.length > 0) return p.accounts;
  const fromSession: string[] | undefined = p?.session?.namespaces?.eip155?.accounts;
  if (fromSession?.length) return fromSession.map((a) => a.split(":").pop() || a);
  return [];
}

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Rebuilds the public wallet state from whatever the provider currently
 * reports. Called after connect, restore, and on every provider event, so the
 * signer always matches the active account and network.
 */
async function syncFromProvider(extra?: Listener): Promise<WalletState> {
  const p = _provider;
  if (!p) return publish({ status: "disconnected" }, extra);

  const accounts = readAccounts(p);
  if (accounts.length === 0) return publish({ status: "disconnected" }, extra);

  const address = accounts[0];
  const chainId = parseChainId(p.chainId);

  if (chainId !== SEPOLIA_CHAIN_ID) {
    return publish(
      {
        status: "wrong_network",
        address,
        chainId,
        error:  `Please switch MetaMask to Sepolia (chainId ${SEPOLIA_CHAIN_ID}). Current: ${chainId}`,
      },
      extra
    );
  }

  try {
    const browser = new BrowserProvider(
      p,
      ethers.Network.from(SEPOLIA_CHAIN_ID),
      { staticNetwork: ethers.Network.from(SEPOLIA_CHAIN_ID) }
    );
    const signer = await browser.getSigner(address);
    return publish({ status: "connected", address, chainId, signer }, extra);
  } catch (err) {
    return publish({ status: "error", address, chainId, error: errMessage(err) }, extra);
  }
}

function bindProviderEvents(p: any): void {
  if (_boundProvider === p || typeof p?.on !== "function") return;
  _boundProvider = p;

  p.on("accountsChanged", () => { void syncFromProvider(); });
  p.on("chainChanged",    () => { void syncFromProvider(); });
  p.on("session_delete",  () => { publish({ status: "disconnected" }); });
  p.on("disconnect",      () => { publish({ status: "disconnected" }); });
}

async function loadProvider(): Promise<any> {
  if (!_provider) {
    _provider = await getPlatformProvider(WC_PROJECT_ID, SEPOLIA_CHAIN_ID);
    bindProviderEvents(_provider);
  }
  return _provider;
}

// ─── Restore a previous session (call once at app start) ─────────────────────

export async function restoreWallet(): Promise<WalletState> {
  if (_state.status === "connected" || _state.status === "connecting") return _state;
  try {
    const p = await loadProvider();
    // WalletConnect re-hydrates its persisted session during init.
    if (readAccounts(p).length > 0) return await syncFromProvider();
  } catch (err) {
    // Silent: the user can still connect manually.
    console.warn("[wallet] restore skipped:", errMessage(err));
  }
  return _state;
}

// ─── Connect Wallet ───────────────────────────────────────────────────────────

export function connectWallet(onStateChange?: Listener): Promise<WalletState> {
  if (_connecting) return _connecting.then((s) => { onStateChange?.(s); return s; });

  _connecting = (async () => {
    publish({ status: "connecting" }, onStateChange);
    try {
      const p = await loadProvider();

      if (readAccounts(p).length === 0) {
        if (typeof p.connect === "function") {
          await p.connect();                                   // WalletConnect → opens MetaMask
        } else if (typeof p.request === "function") {
          await p.request({ method: "eth_requestAccounts" });  // injected browser wallet
        }
      }

      // Injected providers do not expose `accounts`; ask them once.
      if (readAccounts(p).length === 0 && typeof p.request === "function") {
        const accs = (await p.request({ method: "eth_accounts" }).catch(() => [])) as string[];
        if (accs.length > 0) p.accounts = accs;
      }

      if (readAccounts(p).length === 0) throw new Error("No accounts returned from wallet.");
      return await syncFromProvider(onStateChange);
    } catch (err: unknown) {
      const msg = errMessage(err);
      return publish(
        {
          status: "error",
          error:  /user (closed|rejected|denied)|rejected/i.test(msg) ? "Connection cancelled." : msg,
        },
        onStateChange
      );
    } finally {
      _connecting = null;
    }
  })();

  return _connecting;
}

// ─── Disconnect Wallet ────────────────────────────────────────────────────────

export async function disconnectWallet(onStateChange?: Listener): Promise<void> {
  try {
    await _provider?.disconnect?.();
  } catch (_) {
    // Ignore disconnect errors
  } finally {
    publish({ status: "disconnected" }, onStateChange);
  }
}

// ─── Switch to Sepolia ────────────────────────────────────────────────────────

export async function switchToSepolia(onStateChange?: Listener): Promise<void> {
  const p = _provider;
  if (!p) {
    publish({ status: "error", error: "No wallet connected." }, onStateChange);
    return;
  }

  const switchChain = () =>
    p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: SEPOLIA_CHAIN_HEX }] });

  try {
    try {
      await switchChain();
    } catch (err: unknown) {
      const msg = errMessage(err);
      const code = (err as { code?: number })?.code;
      if (code === 4902 || msg.includes("4902") || /unrecognized chain/i.test(msg)) {
        await addSepoliaNetwork(p);
        await switchChain();
      } else {
        throw err;
      }
    }
    // WalletConnect updates p.chainId on the wallet's chainChanged event;
    // reflect the switch immediately if that event has not landed yet.
    if (parseChainId(p.chainId) !== SEPOLIA_CHAIN_ID) p.chainId = SEPOLIA_CHAIN_ID;
    await syncFromProvider(onStateChange);
  } catch (err: unknown) {
    publish(
      { ..._state, status: "wrong_network", error: `Could not switch network: ${errMessage(err)}` },
      onStateChange
    );
  }
}

async function addSepoliaNetwork(p: any): Promise<void> {
  await p.request({
    method: "wallet_addEthereumChain",
    params: [
      {
        chainId:           SEPOLIA_CHAIN_HEX,
        chainName:         "Sepolia Testnet",
        nativeCurrency:    { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
        rpcUrls:           [SEPOLIA_RPC_URL],
        blockExplorerUrls: ["https://sepolia.etherscan.io"],
      },
    ],
  });
}

// ─── Signer access ────────────────────────────────────────────────────────────

/** Current signer, or null unless a wallet is connected on Sepolia. */
export async function getSigner(): Promise<ethers.Signer | null> {
  return _state.status === "connected" && _state.signer ? _state.signer : null;
}

/**
 * Returns a ready-to-use Sepolia signer, connecting the wallet (and switching
 * network) first if needed. Throws an Error with a user-facing message.
 */
export async function requireSigner(): Promise<{ signer: ethers.Signer; address: string }> {
  if (_state.status !== "connected" && _state.status !== "wrong_network") {
    await connectWallet();
  }
  if (_state.status === "wrong_network") {
    await switchToSepolia();
  }
  if (_state.status !== "connected" || !_state.signer || !_state.address) {
    throw new Error(_state.error ?? "Wallet not connected. Connect MetaMask and try again.");
  }
  return { signer: _state.signer, address: _state.address };
}

// ─── Deep-link to MetaMask Mobile ────────────────────────────────────────────

export function openMetaMaskMobile(): void {
  const url = "metamask://";
  Linking.canOpenURL(url).then((can) => {
    if (can) Linking.openURL(url);
    else Linking.openURL("https://metamask.io/download/");
  });
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function shortenAddress(address: string): string {
  if (!address) return "";
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function isSepoliaNetwork(chainId: any): boolean {
  if (!chainId) return false;
  return parseChainId(chainId) === SEPOLIA_CHAIN_ID;
}
