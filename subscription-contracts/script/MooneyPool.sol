// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IUniswapPool {
    function slot0() external view returns (uint160, int24, uint16, uint16, uint16, uint8, bool);
}

interface IQuoter {
    struct Params {
        address tokenIn;
        address tokenOut;
        uint256 amountIn;
        uint24 fee;
        uint160 sqrtPriceLimitX96;
    }

    function quoteExactInputSingle(Params memory params)
        external
        returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 ticksCrossed, uint256 gasEstimate);
}

/// @notice The MOONEY/ETH pool on Arbitrum that the Citizen checkouts buy from.
abstract contract MooneyPool {
    address constant MOONEY_POOL = 0x0ec73F74cF191501BEB9Ed9FA5cd733651854938;
    address constant QUOTER = 0x61fFE014bA17989E743c5F6cB21bF9697530B21e;
    address constant WETH = 0x82aF49447D8a07e3bd95BD0d56f35241523fBab1;
    address constant MOONEY = 0x1Fa56414549BdccBB09916f61f0A5827f779a85c;
    uint24 constant POOL_FEE = 10000;

    /// @dev "Batched buys capped at 1% price impact per swap": EB proposal for
    ///      Q4 2026 and Q1 2027.
    uint256 public constant MAX_IMPACT_BPS = 100;

    function spot() public view returns (uint160 sqrtPriceX96, int24 tick) {
        (sqrtPriceX96, tick,,,,,) = IUniswapPool(MOONEY_POOL).slot0();
    }

    /// @notice ETH for one MOONEY, in wad.
    function mooneyPriceWad() public view returns (uint256) {
        (uint160 s,) = spot();
        return uint256(s) * s / (1 << 96) * 1e18 / (1 << 96);
    }

    /// @notice How far buying MOONEY with `ethIn` moves the price, in hundredths
    ///         of a percent, rounded up.
    function impactBps(uint256 ethIn) public returns (uint256) {
        (uint160 from,) = spot();
        (, uint160 to,,) = IQuoter(QUOTER).quoteExactInputSingle(IQuoter.Params(WETH, MOONEY, ethIn, POOL_FEE, 0));
        uint256 ratio = uint256(to) * 1e18 / from;
        return (ratio * ratio / 1e18 - 1e18 + 1e14 - 1) / 1e14;
    }
}
