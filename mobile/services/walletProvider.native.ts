/**
 * walletProvider.native.ts – Native mobile wallet provider (WalletConnect v2 + Deep Linking)
 */
import { Linking } from "react-native";

export async function getPlatformProvider(projectId: string, chainId: number): Promise<any> {
  if (!projectId) {
    throw new Error("EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID is not configured in .env");
  }

  try {
    const { EthereumProvider } = await import("@walletconnect/ethereum-provider");
    const provider = await EthereumProvider.init({
      projectId,
      chains: [chainId],
      optionalChains: [1, chainId],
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

    // Automatically deep-link directly into MetaMask Mobile when session URI is generated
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
