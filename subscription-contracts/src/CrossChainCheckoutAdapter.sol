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
contract CrossChainCheckoutAdapter {
    uint64 public constant ONE_YEAR = 365 days;

    /// @notice The LayerZero message carries no swap quote, so the MOONEY swap
    ///         accepts any nonzero output. The exposure is the stake quarter.
    uint256 public constant MIN_MOONEY_OUT = 1;

    CitizenCheckout public immutable checkout;
    address public immutable minter;

    event Minted(address indexed to, uint256 tokenId, uint256 paid);
    event Refunded(address indexed to, uint256 amount);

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
        string calldata name,
        string calldata bio,
        string calldata image,
        string calldata location,
        string calldata discord,
        string calldata twitter,
        string calldata website,
        string calldata viewData,
        string calldata formId
    ) external payable {
        require(msg.sender == minter, "minter");
        CitizenCheckout.Profile memory profile = CitizenCheckout.Profile(
            to, name, bio, image, location, discord, twitter, website, viewData, formId
        );
        (, , uint256 total) = checkout.quote(to, ONE_YEAR);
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
