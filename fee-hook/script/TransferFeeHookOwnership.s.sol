// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Script.sol";

interface IOwnable {
    function owner() external view returns (address);
    function transferOwnership(address newOwner) external;
}

interface ISafe {
    function getThreshold() external view returns (uint256);
    function getOwners() external view returns (address[] memory);
}

/// @notice Hands a FeeHook from the single wallet that owns it to MoonDAO's
///         treasury Safe. The owner can send the pool's whole position anywhere
///         with `transferPosition`. Run once per chain, from the current owner.
///         Dry run, which sends nothing:
///
///   cd fee-hook
///   forge script script/TransferFeeHookOwnership.s.sol --rpc-url $RPC --sender $OWNER -vv
///
/// To send, add `--broadcast` and a wallet flag such as `--ledger`.
///
/// @dev The transfer has no accept step and can't be undone by the old owner, so
///      this refuses any new owner that isn't a Safe needing several signatures.
contract TransferFeeHookOwnership is Script {
    function run() external {
        (address feeHook, address safe) = _addresses();
        address owner = IOwnable(feeHook).owner();
        require(owner != safe, "The Safe already owns this FeeHook");
        require(msg.sender == owner, "Set --sender to the FeeHook owner");

        require(safe.code.length > 0, "No Safe at that address on this chain");
        uint256 threshold = ISafe(safe).getThreshold();
        uint256 signers = ISafe(safe).getOwners().length;
        require(threshold >= 2 && signers >= threshold, "The new owner must need several signatures");

        console2.log("FeeHook     ", feeHook);
        console2.log("From        ", owner);
        console2.log("To the Safe ", safe);
        console2.log("Signatures  ", threshold, "of", signers);

        vm.broadcast();
        IOwnable(feeHook).transferOwnership(safe);
        require(IOwnable(feeHook).owner() == safe, "Ownership did not move");
    }

    function _addresses() internal view returns (address feeHook, address safe) {
        if (block.chainid == 1) {
            return (0x1b9f3544dC4915E0C08882d1C3F39B6E464E4844, 0xce4a1E86a5c47CD677338f53DA22A91d85cab2c9);
        }
        if (block.chainid == 42161) {
            return (0x6D9C97c94c88a67d1A93BBC8ccAe3a5322208844, 0xAF26a002d716508b7e375f1f620338442F5470c0);
        }
        if (block.chainid == 8453) {
            return (0x3F74A92F6D68a0638802d32D40a1Cb63C49b0844, 0xAF26a002d716508b7e375f1f620338442F5470c0);
        }
        revert("No FeeHook on this chain");
    }
}
