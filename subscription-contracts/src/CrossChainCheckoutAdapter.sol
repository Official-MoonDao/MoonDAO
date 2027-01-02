// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {CitizenCheckout} from "./CitizenCheckout.sol";

/// @title CrossChainCheckoutAdapter
/// @notice Routes LayerZero citizen mints through CitizenCheckout.
///         The Arbitrum CrossChainMinter calls `getRenewalPrice` and then
///         `mintTo{value: price}` on its `citizenAddress`. Its owner points
///         `citizenAddress` here, so a cross-chain mint pays the full checkout
///         price and buys MOONEY like a direct Arbitrum mint.
///
///         CitizenCheckout.mint swaps any payment above the treasury share, so
///         this contract forwards exactly the checkout total. Any excess, or the
///         whole payment if the checkout reverts, goes to the citizen on
///         Arbitrum, so a failed mint never strands ETH in the LayerZero message.
///
///         Anyone can execute a verified LayerZero message and choose how much
///         ETH goes with it. A payment far below the price is therefore not the
///         citizen's, and it reverts: the message stays valid and the real
///         payment can still arrive. A payment just below the price is taken as
///         theirs, from before a price change, and refunded.
contract CrossChainCheckoutAdapter {
    uint64 public constant ONE_YEAR = 365 days;

    /// @notice The LayerZero message carries no swap quote, so the MOONEY swap
    ///         accepts any nonzero output. The exposure is the stake quarter.
    uint256 public constant MIN_MOONEY_OUT = 1;

    /// @notice Least part of the price, in percent, that counts as a payment.
    ///         Using up someone's message this way gives them that much ETH.
    uint256 public constant MIN_PAYMENT_PERCENT = 90;

    CitizenCheckout public immutable checkout;
    address public immutable minter;

    event Minted(address indexed to, uint256 tokenId, uint256 paid);
    event Refunded(address indexed to, uint256 amount);

    error PaymentMissing(uint256 required, uint256 sent);

    constructor(address checkout_, address minter_) {
        require(checkout_ != address(0) && minter_ != address(0), "address");
        checkout = CitizenCheckout(checkout_);
        minter = minter_;
    }

    /// @notice The minter sends this amount to `mintTo`. Its balance during
    ///         `lzReceive` is the ETH the LayerZero executor delivered, so all of
    ///         it is passed on and either spent or refunded.
    function getRenewalPrice(address, uint64) external view returns (uint256) {
        return msg.sender.balance;
    }

    function mintTo(
        address to,
        string memory name,
        string memory bio,
        string memory image,
        string memory location,
        string memory discord,
        string memory twitter,
        string memory website,
        string memory viewData,
        string memory formId
    ) external payable {
        require(msg.sender == minter, "minter");
        CitizenCheckout.Profile memory profile = CitizenCheckout.Profile(
            to, name, bio, image, location, discord, twitter, website, viewData, formId
        );
        (, , uint256 total) = checkout.quote(to, ONE_YEAR);
        if (msg.value * 100 < total * MIN_PAYMENT_PERCENT) revert PaymentMissing(total, msg.value);
        uint256 refund = msg.value;
        if (msg.value >= total) {
            try checkout.mint{value: total}(profile, MIN_MOONEY_OUT) returns (uint256 tokenId) {
                refund = msg.value - total;
                emit Minted(to, tokenId, total);
            } catch {}
        }
        if (refund > 0) {
            (bool ok,) = to.call{value: refund}("");
            require(ok, "refund");
            emit Refunded(to, refund);
        }
    }
}
