/**
 * wallet.ts – WalletConnect / MetaMask Mobile integration for AgroChain.
 *
 * SECURITY: This file never stores or accesses a private key.
 * All signing happens inside MetaMask Mobile; we only receive the signed result.
 *
 * The app requests wallet approval for EVERY write transaction and waits for
 * on-chain confirmation before updating state.
 */

import { ethers, BrowserProvider } from "ethers";
import { Linking, Platform } from "react-native";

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

// ─── Constants ────────────────────────────────────────────────────────────────

export const SEPOLIA_CHAIN_ID = 11155111;
export const SEPOLIA_CHAIN_HEX = "0xAA36A7";

const WC_PROJECT_ID =
  process.env.EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID ?? "";

// ─── WalletConnect v2 Session (lazy-loaded to avoid native module issues on web) ─

import { getPlatformProvider } from "./walletProvider";

let _web3Provider: BrowserProvider | null = null;
let _wcProvider: any = null;

interface EIP1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
  enable?: () => Promise<string[]>;
  chainId?: number;
}

// ─── Connect Wallet ───────────────────────────────────────────────────────────

export async function connectWallet(
  onStateChange: (state: WalletState) => void
): Promise<WalletState> {
  onStateChange({ status: "connecting" });

  try {
    const provider: EIP1193Provider = await getPlatformProvider(WC_PROJECT_ID, SEPOLIA_CHAIN_ID);
    _wcProvider = provider;

    const anyProvider = provider as any;
    if (typeof anyProvider.connect === "function" && !anyProvider.connected) {
      await anyProvider.connect();
    }

    let accounts: string[] = [];
    if (Array.isArray(anyProvider.accounts) && anyProvider.accounts.length > 0) {
      accounts = anyProvider.accounts;
    } else if (anyProvider.session?.namespaces?.eip155?.accounts?.length) {
      accounts = anyProvider.session.namespaces.eip155.accounts.map((acc: string) => acc.split(":").pop() || acc);
    } else if (provider.request) {
      try {
        accounts = (await provider.request({ method: "eth_accounts" })) as string[];
      } catch (_) {
        accounts = [];
      }
    }

    if (!accounts || accounts.length === 0) {
      throw new Error("No accounts returned from wallet.");
    }

    const address = accounts[0];
    let rawChainId: any = anyProvider.chainId;
    if (!rawChainId && anyProvider.session?.namespaces?.eip155?.chains?.length) {
      const caipChain = anyProvider.session.namespaces.eip155.chains[0];
      if (caipChain) {
        rawChainId = caipChain.split(":")[1];
      }
    }
    if (!rawChainId && provider.request) {
      rawChainId = await provider.request({ method: "eth_chainId" }).catch(() => null);
    }
    const chainId = typeof rawChainId === "string"
      ? (rawChainId.startsWith("0x") ? parseInt(rawChainId, 16) : parseInt(rawChainId, 10))
      : Number(rawChainId || SEPOLIA_CHAIN_ID);

    // Wrap in ethers BrowserProvider
    _web3Provider = new BrowserProvider(provider as any, {
      chainId: SEPOLIA_CHAIN_ID,
      name:    "sepolia",
    });
    let signer: ethers.Signer | undefined = undefined;
    try {
      signer = await _web3Provider.getSigner();
    } catch (_) {}

    // Bind real-time wallet events
    anyProvider.on?.("accountsChanged", (accs: string[]) => {
      if (accs && accs.length > 0) {
        onStateChange({
          status: "connected",
          address: accs[0],
          chainId,
          signer,
        });
      } else {
        onStateChange({ status: "disconnected" });
      }
    });

    anyProvider.on?.("chainChanged", (chain: any) => {
      const cid = typeof chain === "string"
        ? (chain.startsWith("0x") ? parseInt(chain, 16) : parseInt(chain, 10))
        : Number(chain);
      if (cid !== SEPOLIA_CHAIN_ID) {
        onStateChange({
          status: "wrong_network",
          address,
          chainId: cid,
          error: `Please switch to Sepolia (chainId ${SEPOLIA_CHAIN_ID}). Current: ${cid}`,
        });
      } else {
        onStateChange({
          status: "connected",
          address,
          chainId: cid,
          signer,
        });
      }
    });

    anyProvider.on?.("disconnect", () => {
      onStateChange({ status: "disconnected" });
    });

    if (chainId !== SEPOLIA_CHAIN_ID) {
      const state: WalletState = {
        status:  "wrong_network",
        address,
        chainId,
        error:   `Please switch to Sepolia (chainId ${SEPOLIA_CHAIN_ID}). Current: ${chainId}`,
      };
      onStateChange(state);
      return state;
    }

    const state: WalletState = {
      status:  "connected",
      address,
      chainId,
      signer,
    };
    onStateChange(state);
    return state;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const state: WalletState = {
      status: "error",
      error:  msg.includes("User closed") ? "Connection cancelled." : msg,
    };
    onStateChange(state);
    return state;
  }
}

// ─── Disconnect Wallet ────────────────────────────────────────────────────────

export async function disconnectWallet(
  onStateChange: (state: WalletState) => void
): Promise<void> {
  try {
    if (_wcProvider) {
      const p = _wcProvider as { disconnect?: () => Promise<void> };
      await p.disconnect?.();
    }
  } catch (_) {
    // Ignore disconnect errors
  } finally {
    _wcProvider      = null;
    _web3Provider    = null;
    onStateChange({ status: "disconnected" });
  }
}

// ─── Switch to Sepolia ────────────────────────────────────────────────────────

export async function switchToSepolia(
  onStateChange: (state: WalletState) => void
): Promise<void> {
  try {
    const wcProvider = _wcProvider as EIP1193Provider | null;
    if (!wcProvider) throw new Error("No wallet connected.");

    await wcProvider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: SEPOLIA_CHAIN_HEX }],
    });

    let accounts: string[] = [];
    if (wcProvider.request) {
      accounts = (await wcProvider.request({ method: "eth_accounts" })) as string[];
    }
    _web3Provider = new BrowserProvider(wcProvider as any, {
      chainId: SEPOLIA_CHAIN_ID,
      name:    "sepolia",
    });
    const signer = await _web3Provider.getSigner();
    onStateChange({
      status: "connected",
      address: accounts[0],
      chainId: SEPOLIA_CHAIN_ID,
      signer,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    // Chain not added – try adding it
    if (msg.includes("4902") || msg.includes("Unrecognized chain")) {
      await addSepoliaNetwork();
    } else {
      onStateChange({ status: "error", error: msg });
    }
  }
}

async function addSepoliaNetwork(): Promise<void> {
  const wcProvider = _wcProvider as EIP1193Provider | null;
  if (!wcProvider) return;

  await wcProvider.request({
    method: "wallet_addEthereumChain",
    params: [
      {
        chainId:         SEPOLIA_CHAIN_HEX,
        chainName:       "Sepolia Testnet",
        nativeCurrency:  { name: "Ether", symbol: "ETH", decimals: 18 },
        rpcUrls:         ["https://rpc.sepolia.org"],
        blockExplorerUrls: ["https://sepolia.etherscan.io"],
      },
    ],
  });
}

// ─── Get current signer (after connection) ────────────────────────────────────

export async function getSigner(): Promise<ethers.Signer | null> {
  if (!_web3Provider) return null;
  try {
    return await _web3Provider.getSigner();
  } catch {
    return null;
  }
}

// ─── Deep-link to MetaMask Mobile (fallback for non-WC flow) ─────────────────

export function openMetaMaskMobile(): void {
  const url =
    Platform.OS === "ios"
      ? "metamask://"
      : "metamask://";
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
  const num = typeof chainId === "string"
    ? (chainId.startsWith("0x") ? parseInt(chainId, 16) : parseInt(chainId, 10))
    : Number(chainId);
  return num === SEPOLIA_CHAIN_ID;
}
