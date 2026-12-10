// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {EnuguFun} from "../EnuguFun.sol";

/// @notice Deploys EnuguFun. The deployer becomes `admin`.
/// @dev Chain-agnostic: the chain comes from `--rpc-url` and the signer from the environment,
///      so the same script runs unchanged on Arc Testnet (5042002) and Arc mainnet (5042).
///
///      Env:
///        DEPLOYER_PRIVATE_KEY  0x-prefixed private key of the deployer (read here, never logged)
///
///      Example (set the fee cap explicitly; Arc requires maxFeePerGas >= 20 gwei):
///        forge script contracts/script/DeployEnuguFun.s.sol:DeployEnuguFun \
///          --rpc-url "$RPC_URL" --broadcast --with-gas-price 30gwei --priority-gas-price 1gwei
contract DeployEnuguFun is Script {
    function run() external returns (EnuguFun deployed) {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");

        vm.startBroadcast(deployerKey);
        deployed = new EnuguFun();
        vm.stopBroadcast();

        console2.log("chainId", block.chainid);
        console2.log("EnuguFun", address(deployed));
        console2.log("admin", deployed.admin());
    }
}
