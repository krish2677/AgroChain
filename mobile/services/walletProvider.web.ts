/**
 * walletProvider.web.ts – Web browser wallet provider (MetaMask / EIP-1193)
 */
export async function getPlatformProvider(_projectId: string, _chainId: number): Promise<any> {
  if (typeof window !== "undefined" && (window as any).ethereum) {
    return (window as any).ethereum;
  }
  throw new Error(
    "No Ethereum browser wallet found. Please install the MetaMask extension in your browser."
  );
}
