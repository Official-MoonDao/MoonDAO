// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @notice Wallets that may buy a Team year at the nonprofit and school price.
///         MoonDAOTeam only calls `isWhitelisted`.
///
///         An entry works for `WINDOW` and then ends by itself, so the operator
///         adds a wallet just before it pays, every year, and can remove it once
///         it has paid.
contract TeamDiscountList is Ownable {
    uint256 public constant WINDOW = 30 days;

    /// @notice When each wallet's lower price ends.
    mapping(address => uint256) public allowedUntil;

    event NonprofitAdded(address indexed wallet, uint256 allowedUntil);
    event NonprofitRemoved(address indexed wallet);

    constructor(address owner_) Ownable(owner_) {}

    /// @notice Give `wallet` the lower price for the next 30 days.
    function addNonprofit(address wallet) external onlyOwner {
        require(wallet != address(0), "address");
        allowedUntil[wallet] = block.timestamp + WINDOW;
        emit NonprofitAdded(wallet, allowedUntil[wallet]);
    }

    function removeNonprofit(address wallet) external onlyOwner {
        delete allowedUntil[wallet];
        emit NonprofitRemoved(wallet);
    }

    function isWhitelisted(address who) external view returns (bool) {
        return block.timestamp < allowedUntil[who];
    }
}
