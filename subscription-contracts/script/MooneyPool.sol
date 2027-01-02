// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IHooks} from "v4-core/src/interfaces/IHooks.sol";
import {IPoolManager} from "v4-core/src/interfaces/IPoolManager.sol";
import {StateLibrary} from "v4-core/src/libraries/StateLibrary.sol";
import {Currency} from "v4-core/src/types/Currency.sol";
import {PoolIdLibrary} from "v4-core/src/types/PoolId.sol";
import {PoolKey} from "v4-core/src/types/PoolKey.sol";
import {IV4Quoter} from "v4-periphery/src/interfaces/IV4Quoter.sol";

/// @notice The ETH/MOONEY pool on Arbitrum that CitizenCheckoutV3 buys from. The
///         FeeHook owns its liquidity and shares its fees with vMOONEY holders.
abstract contract MooneyPool {
    using PoolIdLibrary for PoolKey;
    using StateLibrary for IPoolManager;

    address constant POOL_MANAGER = 0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32;
    address constant FEE_HOOK = 0x6D9C97c94c88a67d1A93BBC8ccAe3a5322208844;
    address constant QUOTER = 0x3972C00f7ed4885e145823eb7C655375d275A1C5;
    address constant WETH = 0x82aF49447D8a07e3bd95BD0d56f35241523fBab1;
    address constant MOONEY = 0x1Fa56414549BdccBB09916f61f0A5827f779a85c;
    uint24 constant POOL_FEE = 10000;
    int24 constant TICK_SPACING = 200;

    /// @dev For the MOONEY of one sign-up, which was about 3% on Jan 2, 2027. The
    ///      proposal's 1% cap is for "batched buys", such as the treasury's own.
    uint256 public constant MAX_IMPACT_BPS = 350;

    function mooneyPool() public pure returns (PoolKey memory) {
        return PoolKey(Currency.wrap(address(0)), Currency.wrap(MOONEY), POOL_FEE, TICK_SPACING, IHooks(FEE_HOOK));
    }

    /// @notice ETH for one MOONEY, in wad.
    function mooneyPriceWad() public view returns (uint256) {
        (uint160 s,,,) = IPoolManager(POOL_MANAGER).getSlot0(mooneyPool().toId());
        uint256 mooneyPerEth = uint256(s) * s / (1 << 96) * 1e18 / (1 << 96);
        return 1e36 / mooneyPerEth;
    }

    /// @notice How far buying MOONEY with `ethIn` moves the price, in hundredths
    ///         of a percent, rounded up. While the liquidity is the same at every
    ///         price on the way, the average price paid is the geometric mean of
    ///         the prices before and after.
    function impactBps(uint256 ethIn) public returns (uint256) {
        (uint256 out,) = IV4Quoter(QUOTER).quoteExactInputSingle(
            IV4Quoter.QuoteExactSingleParams(mooneyPool(), true, uint128(ethIn), "")
        );
        uint256 paid = (ethIn - ethIn * POOL_FEE / 1e6) * 1e18 / out;
        uint256 ratio = paid * 1e18 / mooneyPriceWad();
        return (ratio * ratio / 1e18 - 1e18 + 1e14 - 1) / 1e14;
    }
}
