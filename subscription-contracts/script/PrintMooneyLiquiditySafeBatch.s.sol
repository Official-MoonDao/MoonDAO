// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {FixedPointMathLib} from "solady/utils/FixedPointMathLib.sol";
import {console, SafeBatchScript} from "./SafeBatchScript.sol";
import {MooneyPool} from "./MooneyPool.sol";

interface IApprove {
    function approve(address spender, uint256 amount) external returns (bool);
    function balanceOf(address who) external view returns (uint256);
}

interface IPositionManager {
    struct MintParams {
        address token0;
        address token1;
        uint24 fee;
        int24 tickLower;
        int24 tickUpper;
        uint256 amount0Desired;
        uint256 amount1Desired;
        uint256 amount0Min;
        uint256 amount1Min;
        address recipient;
        uint256 deadline;
    }

    function mint(MintParams calldata params) external payable returns (uint256, uint128, uint256, uint256);
    function refundETH() external payable;
    function multicall(bytes[] calldata data) external payable returns (bytes[] memory);
}

/// @notice TREASURY Safe batch that adds ETH and MOONEY from the treasury to the
///         MOONEY/ETH pool on Arbitrum, so that the $25 of MOONEY in a $99
///         citizenship moves the price by less than 1%. That is the limit in the
///         approved Q4 2026 and Q1 2027 proposal, and PrintCheckoutV3SafeBatch
///         refuses to make the Citizen file until the pool meets it.
///
///   cd subscription-contracts
///   ETH_USD=1605.47 forge script script/PrintMooneyLiquiditySafeBatch.s.sol \
///     --fork-url https://arb1.arbitrum.io/rpc -vv
///
/// Import script/safe-tx-mooney-liquidity-batch.json in Safe > Transaction
/// Builder, from the Treasury Safe (5 of 7), NOT the Admin Safe. It works for 14
/// days and while the price is within 10% of what it was. After that, or if it
/// fails, make it again.
///
/// The treasury keeps the position, an NFT in the Safe. It earns the pool's 1%
/// fee and can be taken out at app.uniswap.org. Like any such position it ends
/// up with more of whichever of the two fell in price, and outside half to
/// double today's price it stops working.
///
/// Check the MOONEY price it prints against Ethereum before signing. This pool is
/// small enough today for anyone to push its price for a few dollars.
contract PrintMooneyLiquiditySafeBatch is SafeBatchScript, MooneyPool {
    using FixedPointMathLib for uint256;

    address constant TREASURY = 0xAF26a002d716508b7e375f1f620338442F5470c0;
    address constant POSITIONS = 0xC36442b4a4522E871399CD717aBDD847Ab11FE88;

    uint256 constant MOONEY_USD = 25 * USD;
    uint256 constant WAD = 1e18;
    /// @dev A tenth more than needed, for a lower ETH price or a thinner pool.
    uint256 constant HEADROOM_PERCENT = 110;
    /// @dev Ticks from the price to half, or double, of it.
    int24 constant RANGE = 6932;
    int24 constant TICK_SPACING = 200;
    /// @dev ln(1.0001) / 2 in wad: sqrt(1.0001 ^ tick) = exp(tick * this).
    int256 constant HALF_LN_TICK = 49997500166654;
    uint256 constant SQRT_0_9 = 948683298050513799;
    uint256 constant SQRT_1_1 = 1048808848170151546;
    uint256 constant SQRT_1_01 = 1004987562112089027;

    string public constant OUTPUT = "script/safe-tx-mooney-liquidity-batch.json";

    uint256 public ethAmount;
    uint256 public mooneyAmount;

    function safe() public pure override returns (address) {
        return TREASURY;
    }

    function run() external {
        uint256 ethUsd = parseUsd(vm.envString("ETH_USD"));
        checkPrice(ethUsd);
        build(ethUsd);
        string memory amounts = string.concat(
            ethOf(ethAmount), " (", usdOf(ethAmount, ethUsd), ") and ", vm.toString(mooneyAmount / WAD), " MOONEY"
        );
        _write(
            OUTPUT,
            "Add MOONEY liquidity on Arbitrum",
            string.concat(
                _madeAt(ethUsd), "For the TREASURY Safe. Adds up to ", amounts,
                " to the MOONEY/ETH pool. The treasury keeps the position. Works for 14 days."
            )
        );
        console.log(string.concat("1,000,000 MOONEY in this pool: ", usdOf(mooneyPriceWad() * 1_000_000, ethUsd)));
    }

    function build(uint256 ethUsd) public {
        (uint160 sqrtX96, int24 tick) = spot();
        int24 lower = _floor(tick - RANGE);
        int24 upper = _floor(tick + RANGE) + TICK_SPACING;
        uint256 sP = (uint256(sqrtX96) * WAD) >> 96;
        uint256 sA = _sqrtAt(lower);
        uint256 sB = _sqrtAt(upper);

        // Liquidity at which this much ETH, less the 1% fee, moves the price 1%.
        uint256 spent = toWei(MOONEY_USD, ethUsd) * 99 / 100;
        uint256 liquidity = spent.mulWad(HEADROOM_PERCENT * WAD / 100).divWad(sP.mulWad(SQRT_1_01 - WAD));
        ethAmount = liquidity.mulWad(sP - sA);
        mooneyAmount = _mooneyFor(liquidity, sP, sB);
        require(ethAmount <= TREASURY.balance, "the Treasury Safe has too little ETH on Arbitrum");
        require(mooneyAmount <= IApprove(MOONEY).balanceOf(TREASURY), "the Treasury Safe has too little MOONEY");

        // With a lower price all the MOONEY goes in and less ETH, and the other
        // way round. These are the amounts when it has moved by 10%.
        uint256 sLow = sP.mulWad(SQRT_0_9);
        uint256 sHigh = sP.mulWad(SQRT_1_1);
        uint256 minEth = mooneyAmount.mulWad(sLow).fullMulDiv(sB, sB - sLow).mulWad(sLow - sA);
        uint256 minMooney = _mooneyFor(ethAmount.divWad(sHigh - sA), sHigh, sB);

        bytes[] memory steps = new bytes[](2);
        steps[0] = abi.encodeCall(
            IPositionManager.mint,
            (
                IPositionManager.MintParams({
                    token0: MOONEY,
                    token1: WETH,
                    fee: POOL_FEE,
                    tickLower: lower,
                    tickUpper: upper,
                    amount0Desired: mooneyAmount,
                    amount1Desired: ethAmount,
                    amount0Min: minMooney,
                    amount1Min: minEth,
                    recipient: TREASURY,
                    deadline: block.timestamp + 14 days
                })
            )
        );
        steps[1] = abi.encodeCall(IPositionManager.refundETH, ());

        _add(
            MOONEY,
            abi.encodeCall(IApprove.approve, (POSITIONS, mooneyAmount)),
            string.concat("Let Uniswap's position manager take ", vm.toString(mooneyAmount / WAD), " MOONEY")
        );
        _addWithValue(
            POSITIONS,
            ethAmount,
            abi.encodeCall(IPositionManager.multicall, (steps)),
            string.concat("Add up to ", ethOf(ethAmount), " and that MOONEY, and return the ETH that does not fit")
        );
        _add(MOONEY, abi.encodeCall(IApprove.approve, (POSITIONS, 0)), "Take the approval back");
    }

    function _mooneyFor(uint256 liquidity, uint256 s, uint256 sB) private pure returns (uint256) {
        return liquidity.divWad(s).mulWad((sB - s).divWad(sB));
    }

    function _sqrtAt(int24 tick) private pure returns (uint256) {
        return uint256(FixedPointMathLib.expWad(int256(tick) * HALF_LN_TICK));
    }

    /// @dev Down to a multiple of the spacing. Division rounds towards zero.
    function _floor(int24 tick) private pure returns (int24) {
        int24 steps = tick / TICK_SPACING;
        if (tick < 0 && tick % TICK_SPACING != 0) steps--;
        return steps * TICK_SPACING;
    }
}
