import { ethers, artifacts } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
    const signers = await ethers.getSigners();
    if (signers.length === 0) {
        console.error("❌ Error: No signers found!");
        console.error("Please check your .env file in the contracts directory.");
        console.error("Make sure PRIVATE_KEY is set and is at least 64 characters long.");

        // Debug info
        const key = process.env.PRIVATE_KEY;
        console.log("Debug: PRIVATE_KEY length is:", key ? key.length : "undefined");
        process.exit(1);
    }

    const deployer = signers[0];
    console.log("Deploying contracts with the account:", deployer.address);

    // Read wUSDC address from deployment file
    const wusdcAbiPath = path.join(__dirname, "../../frontend/src/abi/wUSDC.json");
    let wUSDC_ADDRESS: string;
    
    if (fs.existsSync(wusdcAbiPath)) {
        const wusdcData = JSON.parse(fs.readFileSync(wusdcAbiPath, 'utf-8'));
        wUSDC_ADDRESS = wusdcData.address;
        console.log("✅ Found wUSDC address from deployment file:", wUSDC_ADDRESS);
    } else {
        // Fallback to hardcoded address if file doesn't exist
        wUSDC_ADDRESS = "0x938A15Bb34Bc28f3a0c07a08b6a31F4FdB8c3310";
        console.log("⚠️  wUSDC.json not found, using fallback address:", wUSDC_ADDRESS);
    }

    const StakingContract = await ethers.deployContract("StakingContract", [wUSDC_ADDRESS]);
    await StakingContract.waitForDeployment();

    console.log(`StakingContract deployed to ${StakingContract.target}`);

    // Save deployment info to frontend
    const abiDir = path.join(__dirname, "../../frontend/src/abi");
    if (!fs.existsSync(abiDir)) {
        fs.mkdirSync(abiDir, { recursive: true });
    }

    const artifact = await artifacts.readArtifact("StakingContract");

    const deploymentData = {
        address: StakingContract.target,
        abi: artifact.abi,
        wUSDC: wUSDC_ADDRESS
    };

    const abiFile = path.join(abiDir, "StakingContract.json");
    fs.writeFileSync(abiFile, JSON.stringify(deploymentData, null, 2));
    console.log(`Deployment data saved to ${abiFile}`);
}

// We recommend this pattern to be able to use async/await everywhere
// and properly handle errors.
main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});

