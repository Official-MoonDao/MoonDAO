// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {SafeBatchScript} from "./SafeBatchScript.sol";
import {TeamDiscountList} from "../src/TeamDiscountList.sol";

interface ITeamAdmin {
    function setDiscountList(address discountList) external;
    function setPricePerSecond(uint256 pricePerSecond) external;
    function setDiscount(uint256 discount) external;
}

/// @notice Admin Safe batch for the Team price: $499 a year, $199 for nonprofits
///         and schools.
///
///   cd subscription-contracts
///   ETH_USD=1605.47 forge script script/PrintTeamPricingSafeBatch.s.sol \
///     --fork-url https://arb1.arbitrum.io/rpc -vv
///
/// Import script/safe-tx-team-pricing-batch.json in Safe > Transaction Builder.
///
/// The order of the calls matters. The list that MoonDAOTeam uses today still
/// holds the wallets that created most existing teams, from when every team was
/// discounted. A discount on that list would give them all the nonprofit price,
/// so the batch moves to an empty list before it turns the discount on.
///
/// Deploy the site first: a site that subtracts `MoonDAOTeam.discount` from the
/// public price would show everyone the nonprofit price.
contract PrintTeamPricingSafeBatch is SafeBatchScript {
    address constant TEAM = 0xAB2C354eC32880C143e87418f80ACc06334Ff55F;
    /// @dev The operations Safe that runs today's Team list: 1 of 3, its owners
    ///      are also owners of the Admin Safe. One signature adds a nonprofit.
    ///      The Admin Safe can replace the whole list at any time.
    address constant LIST_OPERATOR = 0xB39d2874908F64dB33adde8b4739a9bFe83F9cFC;
    bytes32 constant LIST_SALT = keccak256("moonDAO.teamDiscountList.v1");

    uint256 public constant TEAM_USD = 499 * USD;
    /// @dev Parts per thousand off. $499 less 60.1% is $199.10.
    uint256 public constant NONPROFIT_DISCOUNT = 601;

    string public constant OUTPUT = "script/safe-tx-team-pricing-batch.json";

    address public list;
    uint256 public pricePerSecond;

    function run() external {
        uint256 ethUsd = parseUsd(vm.envString("ETH_USD"));
        checkPrice(ethUsd);
        build(ethUsd);
        uint256 year = pricePerSecond * ONE_YEAR;
        uint256 nonprofit = year * (1000 - NONPROFIT_DISCOUNT) / 1000;
        _write(
            OUTPUT,
            "Team price: $499, nonprofits and schools $199",
            string.concat(
                _madeAt(ethUsd), "A Team year becomes ", ethOf(year), " (", usdOf(year, ethUsd), "), or ",
                ethOf(nonprofit), " (", usdOf(nonprofit, ethUsd), ") for a wallet on the new, empty list ",
                vm.toString(list), ", which ", vm.toString(LIST_OPERATOR), " manages."
            )
        );
    }

    function build(uint256 ethUsd) public {
        list = _deploy(
            LIST_SALT,
            abi.encodePacked(type(TeamDiscountList).creationCode, abi.encode(LIST_OPERATOR)),
            "TeamDiscountList, an empty list of nonprofits and schools,"
        );
        uint256 year = toWei(TEAM_USD, ethUsd);
        // Round up, so a year is never a hair under the printed amount.
        pricePerSecond = (year + ONE_YEAR - 1) / ONE_YEAR;
        _add(
            TEAM,
            abi.encodeCall(ITeamAdmin.setDiscountList, (list)),
            string.concat("MoonDAOTeam.setDiscountList(", vm.toString(list), "): stop using the old list")
        );
        _add(
            TEAM,
            abi.encodeCall(ITeamAdmin.setPricePerSecond, (pricePerSecond)),
            string.concat(
                "MoonDAOTeam.setPricePerSecond(", vm.toString(pricePerSecond), "): a year costs ", ethOf(year), ", ",
                usdOf(year, ethUsd)
            )
        );
        _add(
            TEAM,
            abi.encodeCall(ITeamAdmin.setDiscount, (NONPROFIT_DISCOUNT)),
            string.concat(
                "MoonDAOTeam.setDiscount(", vm.toString(NONPROFIT_DISCOUNT),
                "): 60.1% off, but only for wallets on the new list"
            )
        );
    }
}
