// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {LibString} from "solady/utils/LibString.sol";
import {console, SafeBatchScript} from "./SafeBatchScript.sol";
import {MooneyPool} from "./MooneyPool.sol";
import {CitizenCheckoutV3} from "../src/CitizenCheckoutV3.sol";
import {CheckoutOnlyMinter} from "../src/CheckoutOnlyMinter.sol";
import {CrossChainCheckoutAdapter} from "../src/CrossChainCheckoutAdapter.sol";

interface ICitizenAdmin {
    function pricePerSecond() external view returns (uint256);
    function setPricePerSecond(uint256 pricePerSecond) external;
    function setWhitelist(address whitelist) external;
}

interface IFeeHookOwner {
    function owner() external view returns (address);
}

interface IPausable {
    function setPaused(bool paused) external;
}

/// @notice Admin Safe batch for the Citizen price: $99 a year, of which $25 buys
///         MOONEY for the citizen and $25 goes to a valid referrer. Citizens who
///         exist when it runs keep today's price for one more year.
///
///         The MOONEY comes from the FeeHook's pool. The script makes no file
///         while $25 moves that pool's price by more than 3.5%, or while the
///         Treasury Safe does not own the FeeHook: whoever owns it can take the
///         liquidity out, and nobody could then join or renew. To hand it over,
///         run fee-hook/script/TransferFeeHookOwnership.s.sol.
///
///   cd subscription-contracts
///   ETH_USD=1605.47 forge script script/PrintCheckoutV3SafeBatch.s.sol \
///     --fork-url https://arb1.arbitrum.io/rpc -vv
///
/// Import script/safe-tx-checkout-v3-batch.json in Safe > Transaction Builder.
///
/// The addresses do not depend on the ETH price, so the site can be deployed
/// first and keeps working when this file is made again. The site must treat V3
/// as live when `yearPriceWei()` is above zero, not when the code exists: anyone
/// can send the deployment early, and it does nothing until this batch runs.
///
/// Both older checkouts are paused. Closing the mint allowlist stops them from
/// minting, but they could still sell every renewal at the old price.
///
/// After the batch, the CrossChainMinter owner (a single key, not this Safe) can
/// call CrossChainMinter.setCitizenAddress(<printed adapter>) to let other
/// chains mint through V3. It still points at the NFT contract, which has
/// refused its mints since minting closed to everyone but a checkout.
contract PrintCheckoutV3SafeBatch is SafeBatchScript, MooneyPool {
    address constant TREASURY = 0xAF26a002d716508b7e375f1f620338442F5470c0;
    address constant CHECKOUT_V1 = 0xdCad6AD8B576FbD113e17dDB50C924453DE1D04D;
    address constant CHECKOUT_V2 = 0xf4C5B94d830A64fC05b314fEfD722d70d8C97DD2;
    address constant SWAP_ROUTER = 0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45;
    address constant VE = 0xB255c74F8576f18357cE6184DA033c6d93C71899;
    address constant SPONSOR = 0xb206325E6562517532686dFeeEaD4C104D9F5d32;
    address constant CROSS_CHAIN_MINTER = 0x613B64AE4A5f5354bA15c9e5c988A6A32c14b6da;
    address constant USDC = 0xaf88d065e77c8cC2239327C5EDb3A432268e5831;
    address constant USDT = 0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9;
    uint24 constant STABLE_POOL_FEE = 500;

    bytes32 constant CHECKOUT_SALT = keccak256("moonDAO.citizenCheckout.v3");
    bytes32 constant ALLOWLIST_SALT = keccak256("moonDAO.citizenCheckoutAllowlist.v3");
    bytes32 constant ADAPTER_SALT = keccak256("moonDAO.crossChainCheckoutAdapter.v3");

    uint256 public constant CITIZEN_USD = 99 * USD;
    uint256 public constant MOONEY_USD = 25 * USD;
    uint256 public constant REFERRAL_USD = 25 * USD;

    string public constant OUTPUT = "script/safe-tx-checkout-v3-batch.json";

    address public checkout;
    address public allowlist;
    address public adapter;
    uint256 public yearWei;
    uint256 public mooneyWei;
    uint256 public referralWei;

    function run() external {
        uint256 ethUsd = parseUsd(vm.envString("ETH_USD"));
        checkPrice(ethUsd);
        build(ethUsd);
        checkPool();
        checkFeeHookOwner();
        checkSite(checkout);
        _write(
            OUTPUT,
            "Citizen price: $99, with $25 of MOONEY and a $25 referral",
            string.concat(
                _madeAt(ethUsd), "CitizenCheckoutV3 ", vm.toString(checkout), " sells a year for ", ethOf(yearWei),
                " (", usdOf(yearWei, ethUsd), "): ", ethOf(mooneyWei), " buys MOONEY, ", ethOf(referralWei),
                " goes to a valid referrer, the rest to the treasury. Existing citizens get one more year at today's price."
            )
        );
        console.log("Allowlist", allowlist);
        console.log("Cross-chain adapter", adapter);
    }

    /// @notice Reverts while the pool is too thin for one citizen's MOONEY.
    function checkPool() public {
        require(impactBps(mooneyWei) <= MAX_IMPACT_BPS, "the FeeHook's MOONEY pool is too thin: add liquidity first");
    }

    /// @notice Reverts while a single wallet can take the pool's liquidity out.
    function checkFeeHookOwner() public view {
        require(
            IFeeHookOwner(FEE_HOOK).owner() == TREASURY,
            "the Treasury Safe must own the FeeHook first: run fee-hook/script/TransferFeeHookOwnership.s.sol"
        );
    }

    /// @notice Reverts when the site has another address for V3, which happens
    ///         when the contract was changed afterwards. Nobody could then join
    ///         once the batch has paused the older checkouts.
    function checkSite(address v3) public view {
        require(
            LibString.contains(vm.readFile("../ui/const/config.ts"), vm.toString(v3)),
            "put the new CitizenCheckoutV3 address in ui/const/config.ts and deploy the site first"
        );
    }

    function build(uint256 ethUsd) public {
        bytes memory init = abi.encodePacked(
            type(CitizenCheckoutV3).creationCode,
            abi.encode(SAFE, CITIZEN, SWAP_ROUTER, WETH, MOONEY, VE, SPONSOR, POOL_MANAGER, FEE_HOOK)
        );
        checkout = _deploy(CHECKOUT_SALT, init, "CitizenCheckoutV3");
        allowlist = _deploy(
            ALLOWLIST_SALT,
            abi.encodePacked(type(CheckoutOnlyMinter).creationCode, abi.encode(checkout)),
            "CheckoutOnlyMinter, which lets only V3 mint,"
        );
        adapter = _deploy(
            ADAPTER_SALT,
            abi.encodePacked(type(CrossChainCheckoutAdapter).creationCode, abi.encode(checkout, CROSS_CHAIN_MINTER)),
            "CrossChainCheckoutAdapter, for mints from other chains,"
        );
        _add(checkout, abi.encodeCall(CitizenCheckoutV3.setPaymentToken, (USDC, STABLE_POOL_FEE)), "Accept USDC");
        _add(checkout, abi.encodeCall(CitizenCheckoutV3.setPaymentToken, (USDT, STABLE_POOL_FEE)), "Accept USDT");
        _addAmounts(ethUsd);
        // An undo leaves V3 paused. Without this, nobody could join after a redo.
        if (checkout.code.length > 0 && CitizenCheckoutV3(payable(checkout)).paused()) {
            _add(checkout, abi.encodeCall(IPausable.setPaused, (false)), "Unpause CitizenCheckoutV3");
        }
        _add(
            CITIZEN,
            abi.encodeCall(ICitizenAdmin.setWhitelist, (allowlist)),
            "MoonDAOCitizen.setWhitelist: only V3 can mint from now on"
        );
        _add(CHECKOUT_V2, abi.encodeCall(IPausable.setPaused, (true)), "Pause CitizenCheckoutV2");
        _add(CHECKOUT_V1, abi.encodeCall(IPausable.setPaused, (true)), "Pause the first CitizenCheckout");
    }

    /// @dev `setAmounts` records the old price the first time it is called, and
    ///      refuses amounts that leave the treasury less than the NFT contract
    ///      charges. At a high ETH price $49 is less than that, so the first call
    ///      opens the checkout at a placeholder price, the NFT price comes down,
    ///      and the second call sets the real one. All of it is one transaction.
    function _addAmounts(uint256 ethUsd) internal {
        yearWei = toWei(CITIZEN_USD, ethUsd);
        mooneyWei = toWei(MOONEY_USD, ethUsd);
        referralWei = toWei(REFERRAL_USD, ethUsd);
        uint256 nftPerSecond = ICitizenAdmin(CITIZEN).pricePerSecond();
        uint256 treasury = yearWei - mooneyWei - referralWei;
        // PrintCitizenPriceLockSafeBatch has raised the NFT price to V3's price.
        // Keep the two equal: lowering it here would undo the lock.
        uint256 livePrice = checkout.code.length > 0 ? CitizenCheckoutV3(payable(checkout)).yearPriceWei() : 0;
        bool locked = livePrice > 0 && nftPerSecond * ONE_YEAR >= livePrice;
        if (locked) {
            uint256 perSecond = (yearWei + ONE_YEAR - 1) / ONE_YEAR;
            _add(
                CITIZEN,
                abi.encodeCall(ICitizenAdmin.setPricePerSecond, (perSecond)),
                string.concat(
                    "MoonDAOCitizen.setPricePerSecond(", vm.toString(perSecond),
                    "): keep a direct renewal at the checkout price, ", ethOf(yearWei)
                )
            );
        } else if (treasury <= nftPerSecond * ONE_YEAR) {
            _add(
                checkout,
                abi.encodeCall(CitizenCheckoutV3.setAmounts, (0.5 ether, mooneyWei, referralWei)),
                "CitizenCheckoutV3.setAmounts: record existing citizens and today's price (placeholder amounts)"
            );
            // Nine tenths, so a small later change does not hit the same wall.
            uint256 lower = treasury * 9 / 10 / ONE_YEAR;
            _add(
                CITIZEN,
                abi.encodeCall(ICitizenAdmin.setPricePerSecond, (lower)),
                string.concat(
                    "MoonDAOCitizen.setPricePerSecond(", vm.toString(lower), "): lower the NFT contract's own price to ",
                    ethOf(lower * ONE_YEAR), ", below the treasury share of a referred mint"
                )
            );
        }
        _add(
            checkout,
            abi.encodeCall(CitizenCheckoutV3.setAmounts, (yearWei, mooneyWei, referralWei)),
            string.concat(
                "CitizenCheckoutV3.setAmounts: a year costs ", ethOf(yearWei), " (", usdOf(yearWei, ethUsd), "), ",
                ethOf(mooneyWei), " (", usdOf(mooneyWei, ethUsd), ") buys MOONEY, ", ethOf(referralWei), " (",
                usdOf(referralWei, ethUsd), ") pays a referrer"
            )
        );
    }
}
