/**
 * walletProvider.ts – Default export for platform provider
 */
export async function getPlatformProvider(projectId: string, chainId: number): Promise<any> {
  if (typeof window !== "undefined" && (window as any).ethereum) {
    return (window as any).ethereum;
  }
  throw new Error("No provider available for current platform.");
}
