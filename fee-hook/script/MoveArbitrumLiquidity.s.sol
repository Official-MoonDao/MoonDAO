// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Script.sol";

interface IERC20 {
    function balanceOf(address) external view returns (uint256);
    function approve(address, uint256) external returns (bool);
    function transfer(address, uint256) external returns (bool);
}

interface IFeeHook {
    function owner() external view returns (address);
    function transferPosition(address to, uint256 tokenId) external;
}

interface IV4PositionManager {
    function modifyLiquidities(bytes calldata unlockData, uint256 deadline) external payable;
}

interface IV3PositionManager {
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

    function mint(MintParams calldata params)
        external
        payable
        returns (uint256 tokenId, uint128 liquidity, uint256 amount0, uint256 amount1);
    function refundETH() external payable;
}

/// @notice Turns the FeeHook's v4 position into a v3 position owned by the
///         treasury, in the transaction that sends it here. If any step or any
///         minimum fails, that transaction reverts and nothing has moved.
contract ArbitrumLiquidityMover {
    address public constant MOONEY = 0x1Fa56414549BdccBB09916f61f0A5827f779a85c;
    address public constant WETH = 0x82aF49447D8a07e3bd95BD0d56f35241523fBab1;
    address public constant TREASURY = 0xAF26a002d716508b7e375f1f620338442F5470c0;
    address public constant FEE_HOOK = 0x6D9C97c94c88a67d1A93BBC8ccAe3a5322208844;
    address public constant V4_POSITIONS = 0xd88F38F930b7952f2DB2432Cb002E7abbF3dD869;
    address public constant V3_POSITIONS = 0xC36442b4a4522E871399CD717aBDD847Ab11FE88;
    uint256 public constant V4_TOKEN_ID = 101540;

    // The MOONEY/WETH pool CitizenCheckoutV2 buys from.
    uint24 constant V3_FEE = 10000;
    int24 constant FULL_RANGE = 887200;

    // v4 position manager actions
    uint8 constant BURN_POSITION = 3;
    uint8 constant TAKE_PAIR = 17;

    uint256 public immutable minEthIn;
    uint256 public immutable minMooneyIn;

    event Moved(uint256 v3TokenId, uint256 ethOut, uint256 mooneyOut, uint256 ethIn, uint256 mooneyIn);

    constructor(uint256 minEthIn_, uint256 minMooneyIn_) {
        minEthIn = minEthIn_;
        minMooneyIn = minMooneyIn_;
    }

    receive() external payable {}

    function onERC721Received(address, address from, uint256 tokenId, bytes calldata) external returns (bytes4) {
        require(msg.sender == V4_POSITIONS && from == FEE_HOOK && tokenId == V4_TOKEN_ID, "Unexpected NFT");

        // The minimums on the way in also cover the way out: what goes in can't
        // be more than what came out.
        bytes[] memory params = new bytes[](2);
        params[0] = abi.encode(tokenId, uint128(0), uint128(0), bytes(""));
        params[1] = abi.encode(address(0), MOONEY, address(this));
        IV4PositionManager(V4_POSITIONS).modifyLiquidities(
            abi.encode(abi.encodePacked(BURN_POSITION, TAKE_PAIR), params), block.timestamp
        );
        uint256 ethOut = address(this).balance;
        uint256 mooneyOut = IERC20(MOONEY).balanceOf(address(this));

        IERC20(MOONEY).approve(V3_POSITIONS, mooneyOut);
        // MOONEY sorts before WETH on Arbitrum, so it is token0.
        (uint256 v3TokenId,, uint256 mooneyIn, uint256 ethIn) = IV3PositionManager(V3_POSITIONS).mint{value: ethOut}(
            IV3PositionManager.MintParams({
                token0: MOONEY,
                token1: WETH,
                fee: V3_FEE,
                tickLower: -FULL_RANGE,
                tickUpper: FULL_RANGE,
                amount0Desired: mooneyOut,
                amount1Desired: ethOut,
                amount0Min: minMooneyIn,
                amount1Min: minEthIn,
                recipient: TREASURY,
                deadline: block.timestamp
            })
        );

        IV3PositionManager(V3_POSITIONS).refundETH();
        IERC20(MOONEY).transfer(TREASURY, IERC20(MOONEY).balanceOf(address(this)));
        (bool sent,) = TREASURY.call{value: address(this).balance}("");
        require(sent, "ETH to treasury failed");

        emit Moved(v3TokenId, ethOut, mooneyOut, ethIn, mooneyIn);
        return this.onERC721Received.selector;
    }
}

/// @notice Moves the liquidity in Arbitrum's FeeHook pool into the Uniswap v3
///         pool that CitizenCheckoutV2 buys MOONEY from.
///
/// DO NOT SEND THIS once CitizenCheckoutV3 is open. V3 buys from the FeeHook
/// pool, and nobody could join or renew with its liquidity gone.
///
/// The FeeHook owner sends it. Dry run, which sends nothing:
///
///   cd fee-hook
///   forge script script/MoveArbitrumLiquidity.s.sol:MoveArbitrumLiquidity \
///     --rpc-url $RPC --sender $OWNER -vv
///
/// To send, add `--broadcast --slow` and a wallet flag such as `--ledger`.
contract MoveArbitrumLiquidity is Script {
    // How far a pool may move between the rehearsal below and the real thing.
    uint256 constant MAX_SLIPPAGE_BPS = 200;

    // How far apart the two pools may be priced. Each charges 1%, so nobody gains
    // from closing a gap under about 2%. What doesn't fit goes to the treasury.
    uint256 constant MAX_PRICE_GAP_BPS = 400;

    function run() external {
        require(block.chainid == 42161, "Arbitrum only");

        // Rehearse with no minimums to learn the amounts, then undo it.
        uint256 snapshot = vm.snapshotState();
        ArbitrumLiquidityMover rehearsal = new ArbitrumLiquidityMover(0, 0);
        IFeeHook feeHook = IFeeHook(rehearsal.FEE_HOOK());
        uint256 tokenId = rehearsal.V4_TOKEN_ID();
        address owner = feeHook.owner();
        require(msg.sender == owner, "Set --sender to the FeeHook owner");
        vm.recordLogs();
        vm.prank(owner);
        feeHook.transferPosition(address(rehearsal), tokenId);
        (uint256 ethOut, uint256 mooneyOut, uint256 ethIn, uint256 mooneyIn) = _moved(address(rehearsal));
        vm.revertToState(snapshot);

        console2.log("ETH out of the FeeHook pool    ", ethOut);
        console2.log("ETH into the v3 pool           ", ethIn);
        console2.log("MOONEY out of the FeeHook pool ", mooneyOut);
        console2.log("MOONEY into the v3 pool        ", mooneyIn);
        require(
            ethIn >= _less(ethOut, MAX_PRICE_GAP_BPS) && mooneyIn >= _less(mooneyOut, MAX_PRICE_GAP_BPS),
            "The two pools disagree on the price"
        );

        vm.startBroadcast();
        ArbitrumLiquidityMover mover = new ArbitrumLiquidityMover(
            _less(ethIn, MAX_SLIPPAGE_BPS), _less(mooneyIn, MAX_SLIPPAGE_BPS)
        );
        feeHook.transferPosition(address(mover), tokenId);
        vm.stopBroadcast();
    }

    function _moved(address mover) internal returns (uint256, uint256, uint256, uint256) {
        VmSafe.Log[] memory logs = vm.getRecordedLogs();
        for (uint256 i = 0; i < logs.length; i++) {
            if (logs[i].emitter == mover && logs[i].topics[0] == ArbitrumLiquidityMover.Moved.selector) {
                (, uint256 ethOut, uint256 mooneyOut, uint256 ethIn, uint256 mooneyIn) =
                    abi.decode(logs[i].data, (uint256, uint256, uint256, uint256, uint256));
                return (ethOut, mooneyOut, ethIn, mooneyIn);
            }
        }
        revert("Nothing moved");
    }

    function _less(uint256 amount, uint256 bps) internal pure returns (uint256) {
        return amount * (10_000 - bps) / 10_000;
    }
}
