/**
 * walletProvider.native.ts – Native mobile wallet provider (WalletConnect v2 + Deep Linking)
 *
 * One provider instance is created and cached for the app's lifetime.
 * WalletConnect persists its session in AsyncStorage, so `EthereumProvider.init`
 * restores a previous MetaMask session without asking the user to approve again.
 */
import { Linking } from "react-native";

const SEPOLIA_RPC_URL =
  process.env.EXPO_PUBLIC_SEPOLIA_RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com";

let _providerPromise: Promise<any> | null = null;

export function getPlatformProvider(projectId: string, chainId: number): Promise<any> {
  if (!_providerPromise) {
    _providerPromise = createProvider(projectId, chainId).catch((err) => {
      _providerPromise = null; // allow retry after a failed init
      throw err;
    });
  }
  return _providerPromise;
}

async function createProvider(projectId: string, chainId: number): Promise<any> {
  if (!projectId) {
    throw new Error("EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID is not configured in .env");
  }

  try {
    const { EthereumProvider } = await import("@walletconnect/ethereum-provider");
    const provider = await EthereumProvider.init({
      projectId,
      chains: [chainId],
      optionalChains: [chainId],
      // Route read-only RPC traffic (gas, receipts) to our own endpoint
      // instead of WalletConnect's hosted RPC.
      rpcMap: { [chainId]: SEPOLIA_RPC_URL },
      showQrModal: false,
      metadata: {
        name: "AgroChain",
        description: "Farm to market crop traceability",
        url: "https://agrochain.app",
        icons: ["https://agrochain.app/icon.png"],
        redirect: {
          native: "agrochain://",
          universal: "https://agrochain.app",
        },
      },
    });

    // Deep-link into MetaMask Mobile whenever a new pairing URI is produced.
    provider.on("display_uri", async (uri: string) => {
      try {
        const metamaskUrl = `metamask://wc?uri=${encodeURIComponent(uri)}`;
        const universalLink = `https://metamask.app.link/wc?uri=${encodeURIComponent(uri)}`;

        const canOpen = await Linking.canOpenURL(metamaskUrl).catch(() => false);
        if (canOpen) {
          await Linking.openURL(metamaskUrl).catch(() => Linking.openURL(universalLink));
        } else {
          await Linking.openURL(universalLink).catch(() => {
            Linking.openURL("https://metamask.io/download/").catch(() => {});
          });
        }
      } catch (e) {
        console.warn("Could not open wallet link:", e);
      }
    });

    return provider;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`WalletConnect initialization failed: ${msg}`);
  }
}
