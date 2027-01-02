// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Script.sol";
import {CitizenCheckoutV2} from "../src/CitizenCheckoutV2.sol";
import {CheckoutOnlyMinter} from "../src/CheckoutOnlyMinter.sol";
import {CrossChainCheckoutAdapter} from "../src/CrossChainCheckoutAdapter.sol";

interface ICitizenAdmin {
    function setWhitelist(address whitelist) external;
}

/// ALREADY EXECUTED on 2026-12-22. Do not sign it again. Step 2 below, by the
/// CrossChainMinter owner, had not been done as of 2027-01-01.
///
/// @notice Safe Transaction Builder batch for the Admin Safe
///         `0x29B0D7d7f0C88Ce0DF1De5888b37B90A6faF75cB` (Arbitrum, 2 of 4)
///         that replaces CitizenCheckout with CitizenCheckoutV2 (referral
///         rewards). The batch CREATE2-deploys V2, its CheckoutOnlyMinter,
///         and a CrossChainCheckoutAdapter pointed at V2, then points the
///         citizen mint allowlist at the new checkout. Prices, the treasury
///         share, and the sponsor key stay exactly as they are.
///
///   cd subscription-contracts
///   forge script script/PrintCheckoutV2SafeBatch.s.sol --via-ir -vv
///
/// Import script/safe-tx-checkout-v2-batch.json in Safe → Transaction Builder.
///
/// After the batch executes:
///   1. Update CITIZEN_CHECKOUT_V2_ADDRESSES.arbitrum in ui/const/config.ts
///      to the printed CitizenCheckoutV2 address.
///   2. The CrossChainMinter owner (an EOA, not this Safe) calls
///      CrossChainMinter(0x613B64AE4A5f5354bA15c9e5c988A6A32c14b6da)
///      .setCitizenAddress(<printed adapter>) so cross-chain mints route
///      through V2.
contract PrintCheckoutV2SafeBatch is Script {
    address constant SAFE = 0x29B0D7d7f0C88Ce0DF1De5888b37B90A6faF75cB;
    address constant CITIZEN = 0x6E464F19e0fEF3DB0f3eF9FD3DA91A297DbFE002;
    address constant CREATE2 = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    address constant SWAP_ROUTER = 0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45;
    address constant WETH = 0x82aF49447D8a07e3bd95BD0d56f35241523fBab1;
    address constant MOONEY = 0x1Fa56414549BdccBB09916f61f0A5827f779a85c;
    address constant VE = 0xB255c74F8576f18357cE6184DA033c6d93C71899;
    address constant SPONSOR = 0xb206325E6562517532686dFeeEaD4C104D9F5d32;
    address constant CROSS_CHAIN_MINTER = 0x613B64AE4A5f5354bA15c9e5c988A6A32c14b6da;
    uint24 constant POOL_FEE = 10000;

    // Accepted stablecoins and the fee tier of their WETH pools (the deepest
    // tier for each on Arbitrum as of Dec 2026).
    address constant USDC = 0xaf88d065e77c8cC2239327C5EDb3A432268e5831;
    address constant USDT = 0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9;
    uint24 constant STABLE_POOL_FEE = 500;

    bytes32 constant CHECKOUT_SALT = keccak256("moonDAO.citizenCheckout.v2");
    bytes32 constant ALLOWLIST_SALT = keccak256("moonDAO.citizenCheckoutAllowlist.v2");
    bytes32 constant ADAPTER_SALT = keccak256("moonDAO.crossChainCheckoutAdapter.v2");

    string constant OUTPUT = "script/safe-tx-checkout-v2-batch.json";

    function run() external {
        bytes memory checkoutInit = abi.encodePacked(
            type(CitizenCheckoutV2).creationCode,
            abi.encode(SAFE, CITIZEN, SWAP_ROUTER, WETH, MOONEY, VE, SPONSOR, POOL_FEE)
        );
        address checkout = vm.computeCreate2Address(CHECKOUT_SALT, keccak256(checkoutInit), CREATE2);

        bytes memory allowInit = abi.encodePacked(
            type(CheckoutOnlyMinter).creationCode,
            abi.encode(checkout)
        );
        address allowlist = vm.computeCreate2Address(ALLOWLIST_SALT, keccak256(allowInit), CREATE2);

        bytes memory adapterInit = abi.encodePacked(
            type(CrossChainCheckoutAdapter).creationCode,
            abi.encode(checkout, CROSS_CHAIN_MINTER)
        );
        address adapter = vm.computeCreate2Address(ADAPTER_SALT, keccak256(adapterInit), CREATE2);

        string memory txs;
        uint256 n;
        txs = _append(txs, n++, CREATE2, abi.encodePacked(CHECKOUT_SALT, checkoutInit));
        txs = _append(txs, n++, CREATE2, abi.encodePacked(ALLOWLIST_SALT, allowInit));
        txs = _append(txs, n++, CREATE2, abi.encodePacked(ADAPTER_SALT, adapterInit));
        txs = _append(txs, n++, checkout, abi.encodeCall(CitizenCheckoutV2.setPaymentToken, (USDC, STABLE_POOL_FEE)));
        txs = _append(txs, n++, checkout, abi.encodeCall(CitizenCheckoutV2.setPaymentToken, (USDT, STABLE_POOL_FEE)));
        txs = _append(txs, n++, CITIZEN, abi.encodeCall(ICitizenAdmin.setWhitelist, (allowlist)));

        string memory json = string.concat(
            "{\"version\":\"1.0\",",
            "\"chainId\":\"42161\",",
            "\"createdAt\":0,",
            "\"meta\":{\"name\":\"Citizen checkout v2 (referral rewards)\",",
            "\"description\":\"Deploy CitizenCheckoutV2 ", vm.toString(checkout),
            ", allowlist ", vm.toString(allowlist),
            ", cross-chain adapter ", vm.toString(adapter),
            ". Referrers who hold a citizen NFT earn 10% of a referred mint in ETH, out of the MOONEY quarter. Mints and renewals can also be paid in USDC or USDT, swapped to ETH at purchase. Treasury share and wallet price unchanged.\",",
            "\"txBuilderVersion\":\"1.16.5\",",
            "\"createdFromSafeAddress\":\"", vm.toString(SAFE), "\"},",
            "\"transactions\":[", txs, "]}"
        );
        vm.writeFile(OUTPUT, json);

        console.log("CitizenCheckoutV2", checkout);
        console.log("CheckoutOnlyMinter", allowlist);
        console.log("CrossChainCheckoutAdapter", adapter);
        console.log("Transactions", n);
        console.log("Wrote", OUTPUT);
        console.log("After execution: set ui config CITIZEN_CHECKOUT_V2_ADDRESSES.arbitrum, and have the");
        console.log("CrossChainMinter owner call setCitizenAddress(adapter).");
    }

    function _append(string memory acc, uint256 index, address to, bytes memory data)
        internal
        pure
        returns (string memory)
    {
        string memory obj = string.concat(
            "{\"to\":\"", vm.toString(to), "\",",
            "\"value\":\"0\",",
            "\"data\":\"", vm.toString(data), "\",",
            "\"contractMethod\":null,\"contractInputsValues\":null}"
        );
        return index == 0 ? obj : string.concat(acc, ",", obj);
    }
}
