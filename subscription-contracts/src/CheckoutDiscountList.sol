// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IDiscountList {
    function isWhitelisted(address who) external view returns (bool);
}

interface ISettling {
    function settling() external view returns (bool);
}

/// @notice Optional discount list for MoonDAOCitizen that lets the price on the
///         NFT contract be higher than what CitizenCheckoutV3 charges.
///
///         MoonDAOCitizen has one price, and anyone can pay it directly. Left
///         low, it is a way around the checkout. Raised on its own, it would
///         block renewals at the old price. MoonDAOCitizen takes 100% off for a
///         listed wallet and still forwards all the ETH it is sent, so this list
///         answers yes while the checkout is inside a call it has been paid
///         for. The checkout then sends the right treasury share, and everyone
///         else pays the full price. Free invites keep using `invites`, the
///         list the server already manages.
contract CheckoutDiscountList {
    IDiscountList public immutable invites;
    ISettling public immutable checkout;

    constructor(address invites_, address checkout_) {
        require(invites_ != address(0) && checkout_ != address(0), "address");
        invites = IDiscountList(invites_);
        checkout = ISettling(checkout_);
    }

    function isWhitelisted(address who) external view returns (bool) {
        return checkout.settling() || invites.isWhitelisted(who);
    }
}
