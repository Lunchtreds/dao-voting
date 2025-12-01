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

    // Read StakingContract address from deployment file
    const stakingAbiPath = path.join(__dirname, "../../frontend/src/abi/StakingContract.json");
    let STAKING_ADDRESS: string;
    
    if (fs.existsSync(stakingAbiPath)) {
        const stakingData = JSON.parse(fs.readFileSync(stakingAbiPath, 'utf-8'));
        STAKING_ADDRESS = stakingData.address;
        console.log("✅ Found StakingContract address from deployment file:", STAKING_ADDRESS);
    } else {
        // Fallback to hardcoded address if file doesn't exist
        STAKING_ADDRESS = "0xB7841801e4c496c53Ac12f23F7aF14AFe45490A2";
        console.log("⚠️  StakingContract.json not found, using fallback address:", STAKING_ADDRESS);
    }

    const VotingContract = await ethers.deployContract("VotingContract", [STAKING_ADDRESS]);
    await VotingContract.waitForDeployment();

    console.log(`VotingContract deployed to ${VotingContract.target}`);
    console.log(`Owner: ${deployer.address}`);

    // Save deployment info to frontend
    const abiDir = path.join(__dirname, "../../frontend/src/abi");
    if (!fs.existsSync(abiDir)) {
        fs.mkdirSync(abiDir, { recursive: true });
    }

    const artifact = await artifacts.readArtifact("VotingContract");

    const deploymentData = {
        address: VotingContract.target,
        abi: artifact.abi,
        staking: STAKING_ADDRESS,
        owner: deployer.address
    };

    const abiFile = path.join(abiDir, "VotingContract.json");
    fs.writeFileSync(abiFile, JSON.stringify(deploymentData, null, 2));
    console.log(`Deployment data saved to ${abiFile}`);
}

// We recommend this pattern to be able to use async/await everywhere
// and properly handle errors.
main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});

