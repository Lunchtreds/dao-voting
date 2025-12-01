// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC20} from "@openzeppelin/contracts/interfaces/IERC20.sol";
import {ERC7984ERC20Wrapper, ERC7984} from "../openzeppelin-confidential-contracts/contracts/token/ERC7984/extensions/ERC7984ERC20Wrapper.sol";

/// @title Confidential Wrapped USDC (wUSDC)
/// @notice Wraps USDC faucet on Sepolia into confidential token using Zama FHEVM
contract wUSDC is ERC7984ERC20Wrapper, ZamaEthereumConfig {
    constructor()
        ERC7984ERC20Wrapper(IERC20(0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238))
        ERC7984("Confidential USDC", "wUSDC", "")
    {}
}
