// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {PoolDeployer} from "./PoolDeployer.sol";

/// @notice Holds the PoolDeployer creation code for MissionCreator, which is at
///         the contract size limit. MissionCreator calls it with delegatecall, so
///         MissionCreator is still the PoolDeployer's `factory`.
library MissionPoolDeployerFactory {
    function deploy(address feeHook, address positionManager, address owner) external returns (address) {
        return address(new PoolDeployer(feeHook, positionManager, owner));
    }
}
