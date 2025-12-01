// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "../openzeppelin-confidential-contracts/contracts/interfaces/IERC7984.sol";

contract StakingContract is ZamaEthereumConfig {
    struct StakeInfo {
        euint64 votingPower;     // encrypted wUSDC staked
        uint64 lockEnd;          // timestamp unlock
        bool hasStaked;
    }

    IERC7984 public wUSDC; // Confidential token

    mapping(address => StakeInfo) public stakes;

    constructor(address _wusdc) {
        wUSDC = IERC7984(_wusdc);
    }

    /// @notice Lock wUSDC with confidential amount
    function stake(
        externalEuint64 encryptedAmount,
        bytes calldata proof,
        uint8 lockMonths
    ) external {
        require(!stakes[msg.sender].hasStaked, "Already staked");
        require(lockMonths == 1 || lockMonths == 3 || lockMonths == 6, "Invalid lock");

        // 1) Decode inside staking contract
        // This verifies the proof in the context of this contract (StakingContract)
        euint64 amount = FHE.fromExternal(encryptedAmount, proof);
        
        // 2) Allow wUSDC to use this handle
        FHE.allowTransient(amount, address(wUSDC));
        
        // 3) Proper ERC7984 transfer
        euint64 transferred = wUSDC.confidentialTransferFrom(msg.sender, address(this), amount);

        // 4) Save voting power (use transferred handle from transfer)
        stakes[msg.sender].votingPower = transferred;
        stakes[msg.sender].lockEnd = uint64(block.timestamp + lockMonths * 30 days);
        stakes[msg.sender].hasStaked = true;

        // 5) Allow user to decrypt voting power AFTER saving to mapping
        // Must allow the handle that was saved, not the original amount
        FHE.allow(stakes[msg.sender].votingPower, msg.sender);
        FHE.allowThis(stakes[msg.sender].votingPower);
    }

    /// @notice VotingContract will read encrypted voting power here
    /// Automatically allows the calling contract to use the encrypted value
    function getEncryptedVotingPower(address user) external returns (euint64) {
        require(stakes[user].hasStaked, "Not staked");
        
        // Automatically allow the calling contract (VotingContract) to use this encrypted value
        // This is required for VotingContract to perform FHE operations (like FHE.add)
        FHE.allow(stakes[user].votingPower, msg.sender);
        
        return stakes[user].votingPower;
    }

    /// (Optional) unlock if needed — currently we keep funds locked
}
