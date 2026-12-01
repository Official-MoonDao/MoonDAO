// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Script.sol";

interface ITeamPricing {
    function setPricePerSecond(uint256 pricePerSecond) external;
}

/// @notice Safe Transaction Builder batch for the Admin Safe
///         `0x29B0D7d7f0C88Ce0DF1De5888b37B90A6faF75cB` (Arbitrum, 2 of 4).
///
/// Sets the team year to 0.30 ETH (about $500 at $1,658 ETH). Discount stays 0.
///
///   cd subscription-contracts
///   forge script script/PrintTeamPriceSafeBatch.s.sol -vv
///
/// Import script/safe-tx-team-price-batch.json in Safe → Transaction Builder.
contract PrintTeamPriceSafeBatch is Script {
    address constant SAFE = 0x29B0D7d7f0C88Ce0DF1De5888b37B90A6faF75cB;
    address constant TEAM = 0xAB2C354eC32880C143e87418f80ACc06334Ff55F;

    // 0.30 ETH / 365 days.
    uint256 constant TEAM_PRICE_PER_SECOND = 9512937595;

    string constant OUTPUT = "script/safe-tx-team-price-batch.json";

    function run() external {
        bytes memory data = abi.encodeCall(ITeamPricing.setPricePerSecond, (TEAM_PRICE_PER_SECOND));

        string memory json = string.concat(
            "{\"version\":\"1.0\",",
            "\"chainId\":\"42161\",",
            "\"createdAt\":0,",
            "\"meta\":{\"name\":\"Team price 0.30 ETH\",",
            "\"description\":\"Team year 0.30 ETH (about $500). Discount unchanged.\",",
            "\"txBuilderVersion\":\"1.16.5\",",
            "\"createdFromSafeAddress\":\"", vm.toString(SAFE), "\"},",
            "\"transactions\":[{\"to\":\"", vm.toString(TEAM), "\",",
            "\"value\":\"0\",",
            "\"data\":\"", vm.toString(data), "\",",
            "\"contractMethod\":null,\"contractInputsValues\":null}]}"
        );
        vm.writeFile(OUTPUT, json);
        console.log("Wrote", OUTPUT);
    }
}
