import { ethers, run, network } from "hardhat";

async function main() {
  console.log("=".repeat(60));
  console.log("AgroChain Deployment Script");
  console.log("=".repeat(60));
  console.log(`Network: ${network.name} (chainId: ${network.config.chainId})`);

  const [deployer] = await ethers.getSigners();
  console.log(`Deployer: ${deployer.address}`);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`Deployer balance: ${ethers.formatEther(balance)} ETH`);

  if (network.name === "sepolia" && balance < ethers.parseEther("0.01")) {
    throw new Error("Deployer balance too low. Get Sepolia test ETH from a faucet.");
  }

  console.log("\n🚀 Deploying AgroChain contract...");
  const AgroChainFactory = await ethers.getContractFactory("AgroChain");
  const agroChain = await AgroChainFactory.deploy();
  await agroChain.waitForDeployment();

  const address = await agroChain.getAddress();
  const deployTx = agroChain.deploymentTransaction();
  const receipt = deployTx ? await deployTx.wait() : null;

  console.log("\n✅ AgroChain deployed successfully!");
  console.log(`Contract Address : ${address}`);
  if (receipt) {
    console.log(`Tx Hash          : ${deployTx?.hash}`);
    console.log(`Block            : ${receipt.blockNumber}`);
    console.log(`Gas used         : ${receipt.gasUsed.toString()}`);
  }

  if (network.name === "sepolia") {
    console.log(`\n🔍 Sepolia Explorer:`);
    console.log(`  Contract : https://sepolia.etherscan.io/address/${address}`);
    if (deployTx) {
      console.log(`  Deploy Tx: https://sepolia.etherscan.io/tx/${deployTx.hash}`);
    }

    // Etherscan verification (requires ETHERSCAN_API_KEY in .env)
    const apiKey = process.env.ETHERSCAN_API_KEY;
    if (apiKey) {
      console.log("\n⏳ Waiting 30 s for Etherscan to index the contract...");
      await new Promise((r) => setTimeout(r, 30_000));
      try {
        console.log("📋 Verifying on Etherscan...");
        await run("verify:verify", {
          address,
          constructorArguments: [],
        });
        console.log("✅ Contract verified on Etherscan!");
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("Already Verified")) {
          console.log("✅ Contract already verified.");
        } else {
          console.warn("⚠️  Etherscan verification failed:", msg);
        }
      }
    } else {
      console.log("\n⚠️  Skipping Etherscan verification (ETHERSCAN_API_KEY not set).");
      console.log("   Verify manually:");
      console.log(`   npx hardhat verify --network sepolia ${address}`);
    }
  }

  // Write address to a shared file for seed.ts and the mobile app
  const { writeFileSync } = await import("fs");
  const deployedInfo = {
    network: network.name,
    chainId: network.config.chainId,
    contractAddress: address,
    deployerAddress: deployer.address,
    deployTxHash: deployTx?.hash ?? null,
    deployedAt: new Date().toISOString(),
  };

  writeFileSync(
    "./deployed.json",
    JSON.stringify(deployedInfo, null, 2)
  );
  console.log("\n📁 Contract address saved to blockchain/deployed.json");
  console.log("   Copy the address to mobile/.env as EXPO_PUBLIC_CONTRACT_ADDRESS");
}

main().catch((err) => {
  console.error("❌ Deployment failed:", err);
  process.exitCode = 1;
});
