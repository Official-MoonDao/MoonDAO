// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {SafeBatchScript} from "./SafeBatchScript.sol";

interface ITeamAdmin {
    function setPricePerSecond(uint256 pricePerSecond) external;
}

/// @notice Admin Safe batch for the Team price: $499 a year.
///
///   cd subscription-contracts
///   ETH_USD=1605.47 forge script script/PrintTeamPricingSafeBatch.s.sol \
///     --fork-url https://arb1.arbitrum.io/rpc -vv
///
/// Import script/safe-tx-team-pricing-batch.json in Safe > Transaction Builder.
///
/// Nonprofits and schools pay $199. They pay the full price and MoonDAO refunds
/// the difference by hand. Do NOT use `MoonDAOTeam.setDiscount` for that.
/// `renewSubscription` prices by an address the caller types in, so while the
/// discount is on and any wallet is listed, every Team can renew at the lower
/// price. The list in use today also still holds the wallets that created most
/// existing Teams.
contract PrintTeamPricingSafeBatch is SafeBatchScript {
    address constant TEAM = 0xAB2C354eC32880C143e87418f80ACc06334Ff55F;

    uint256 public constant TEAM_USD = 499 * USD;

    string public constant OUTPUT = "script/safe-tx-team-pricing-batch.json";

    uint256 public pricePerSecond;

    function run() external {
        uint256 ethUsd = parseUsd(vm.envString("ETH_USD"));
        checkPrice(ethUsd);
        build(ethUsd);
        uint256 year = pricePerSecond * ONE_YEAR;
        _write(
            OUTPUT,
            "Team price: $499",
            string.concat(
                _madeAt(ethUsd), "A Team year becomes ", ethOf(year), " (", usdOf(year, ethUsd),
                ") for everyone. Nonprofits and schools are refunded down to $199 by hand."
            )
        );
    }

    function build(uint256 ethUsd) public {
        uint256 year = toWei(TEAM_USD, ethUsd);
        // Round up, so a year is never a hair under the printed amount.
        pricePerSecond = (year + ONE_YEAR - 1) / ONE_YEAR;
        _add(
            TEAM,
            abi.encodeCall(ITeamAdmin.setPricePerSecond, (pricePerSecond)),
            string.concat(
                "MoonDAOTeam.setPricePerSecond(", vm.toString(pricePerSecond), "): a year costs ", ethOf(year), ", ",
                usdOf(year, ethUsd)
            )
        );
    }
}
