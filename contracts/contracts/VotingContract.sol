// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, euint8, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import "./StakingContract.sol";

contract VotingContract is ZamaEthereumConfig {

    struct VotingSession {
        string question;
        uint64 startTime;
        uint64 endTime;
        bool active;
        euint64 yesTotal;
        euint64 noTotal;
        euint64 abstainTotal;
        mapping(address => bool) voted;
    }

    StakingContract public staking;

    uint256 public sessionId;
    mapping(uint256 => VotingSession) public sessions;

    address public owner;

    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }

    constructor(address _staking) {
        staking = StakingContract(_staking);
        owner = msg.sender;
    }

    /// @notice Create a new voting session
    function createVoting(
        string memory question,
        uint64 startTime,
        uint64 endTime
    ) external onlyOwner {
        require(endTime > startTime, "Invalid time");

        sessionId += 1;
        VotingSession storage s = sessions[sessionId];
        s.question = question;
        s.startTime = startTime;
        s.endTime = endTime;
        s.active = true;
    }

    /// @notice User votes with encrypted choice (0=abstain,1=yes,2=no)
    function vote(
        uint256 id,
        externalEuint8 encryptedChoice,
        bytes calldata proof
    ) external {
        VotingSession storage s = sessions[id];
        require(s.active, "not active");
        require(block.timestamp >= s.startTime, "not started");
        require(block.timestamp < s.endTime, "ended");
        require(s.voted[msg.sender] == false, "already voted");

        s.voted[msg.sender] = true;

        // Convert encrypted choice -> euint8
        euint8 choice = FHE.fromExternal(encryptedChoice, proof);

        // Get encrypted voting power from staking contract
        euint64 weight = staking.getEncryptedVotingPower(msg.sender);

        // Accumulate
        // choice == 1 → yes
        // choice == 2 → no
        // else → abstain
        euint64 zero = FHE.asEuint64(0);

        // yesTotal += weight IF choice == 1
        s.yesTotal = FHE.add(s.yesTotal,
            FHE.select(FHE.eq(choice, 1), weight, zero)
        );

        // noTotal += weight IF choice == 2
        s.noTotal = FHE.add(s.noTotal,
            FHE.select(FHE.eq(choice, 2), weight, zero)
        );

        // abstainTotal += weight IF choice == 0
        s.abstainTotal = FHE.add(s.abstainTotal,
            FHE.select(FHE.eq(choice, 0), weight, zero)
        );
    }

    /// @notice End voting & make results decryptable
    /// Owner can end voting at any time (even before endTime for emergency cases)
    function endVoting(uint256 id) external onlyOwner {
        VotingSession storage s = sessions[id];
        require(s.active, "not active");
        // Removed: require(block.timestamp >= s.endTime, "not ended");
        // Owner can end voting at any time for flexibility

        s.active = false;

        // Make results publicly decryptable
        FHE.makePubliclyDecryptable(s.yesTotal);
        FHE.makePubliclyDecryptable(s.noTotal);
        FHE.makePubliclyDecryptable(s.abstainTotal);
    }

    /// Frontend will use instance.publicDecrypt() to read totals.
}
