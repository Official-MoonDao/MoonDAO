// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {SafeBatchScript} from "./SafeBatchScript.sol";
import {CheckoutDiscountList} from "../src/CheckoutDiscountList.sol";
import {CitizenCheckoutV3} from "../src/CitizenCheckoutV3.sol";
import {PrintCheckoutV3SafeBatch} from "./PrintCheckoutV3SafeBatch.s.sol";

interface ICitizenPriceAdmin {
    function setDiscountList(address discountList) external;
    function setPricePerSecond(uint256 pricePerSecond) external;
}

/// @notice Optional Admin Safe batch, for after CitizenCheckoutV3 is live. It
///         raises the price on MoonDAOCitizen itself to the full checkout price,
///         so calling that contract directly is no longer a cheaper way to renew.
///         What a citizen pays in the checkout does not change.
///
///   cd subscription-contracts
///   forge script script/PrintCitizenPriceLockSafeBatch.s.sol \
///     --fork-url https://arb1.arbitrum.io/rpc -vv
///
/// Import script/safe-tx-citizen-price-lock-batch.json in Safe > Transaction
/// Builder. The price is read from the live checkout, so there is no ETH input
/// and the file can only be made once V3 is open.
///
/// Before signing, check that nothing on the site or server works out a Citizen
/// price from `MoonDAOCitizen.getRenewalPrice` or `pricePerSecond`. Those would
/// now read the full price, including for mints the server sponsors without an
/// invite.
contract PrintCitizenPriceLockSafeBatch is SafeBatchScript {
    /// @dev The list the server manages for free invites and trials.
    address constant INVITES = 0x755D48e6C3744B723bd0326C57F99A92a3Ca3287;
    bytes32 constant LIST_SALT = keccak256("moonDAO.checkoutDiscountList.v1");

    string public constant OUTPUT = "script/safe-tx-citizen-price-lock-batch.json";

    address public list;

    function run() external {
        require(block.chainid == 42161, "run with an Arbitrum --fork-url");
        PrintCheckoutV3SafeBatch v3 = new PrintCheckoutV3SafeBatch();
        v3.build(2000 * USD); // Any price: only the address is used.
        build(v3.checkout());
        _write(
            OUTPUT,
            "Citizen price lock",
            "Renewing on the NFT contract directly will cost the same as the checkout."
        );
    }

    function build(address checkout) public {
        uint256 yearWei = checkout.code.length > 0 ? CitizenCheckoutV3(payable(checkout)).yearPriceWei() : 0;
        require(yearWei > 0, "CitizenCheckoutV3 is not open yet");
        list = _deploy(
            LIST_SALT,
            abi.encodePacked(type(CheckoutDiscountList).creationCode, abi.encode(INVITES, checkout)),
            "CheckoutDiscountList"
        );
        // The list goes first. With the price first, renewals at the old price
        // would be blocked if the batch were ever split.
        _add(
            CITIZEN,
            abi.encodeCall(ICitizenPriceAdmin.setDiscountList, (list)),
            "MoonDAOCitizen.setDiscountList: the free-invite list, plus the checkout while it is being paid"
        );
        uint256 perSecond = (yearWei + ONE_YEAR - 1) / ONE_YEAR;
        _add(
            CITIZEN,
            abi.encodeCall(ICitizenPriceAdmin.setPricePerSecond, (perSecond)),
            string.concat(
                "MoonDAOCitizen.setPricePerSecond(", vm.toString(perSecond), "): a direct renewal costs ", ethOf(yearWei)
            )
        );
    }
}
