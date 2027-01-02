// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// `std/` (not `forge-std/`) so Test and Config share one forge-std source unit.
import "std/Test.sol";
import {Config} from "base/Config.sol";
import {JBConstants} from "@nana-core-v5/libraries/JBConstants.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {DePrizeRegistry} from "../../src/deprize/DePrizeRegistry.sol";
import {IDePrizeRegistry} from "../../src/deprize/IDePrizeRegistry.sol";
import {DePrizeMint} from "../../src/deprize/DePrizeMint.sol";
import {DePrizeRedeem} from "../../src/deprize/DePrizeRedeem.sol";
import {IConditionalTokens} from "../../src/deprize/interfaces/IConditionalTokens.sol";
import {ILMSRMarketMaker} from "../../src/deprize/interfaces/ILMSRMarketMaker.sol";
import {IWETH} from "../../src/deprize/interfaces/IWETH.sol";
import {DePrizeResolve} from "../../script/deprize/DePrizeResolve.s.sol";

interface ISafe {
    function getOwners() external view returns (address[] memory);
    function getThreshold() external view returns (uint256);
    function nonce() external view returns (uint256);
    function approveHash(bytes32 hash) external;
    function getTransactionHash(
        address to,
        uint256 value,
        bytes calldata data,
        uint8 operation,
        uint256 safeTxGas,
        uint256 baseGas,
        uint256 gasPrice,
        address gasToken,
        address refundReceiver,
        uint256 nonce_
    ) external view returns (bytes32);
    function execTransaction(
        address to,
        uint256 value,
        bytes calldata data,
        uint8 operation,
        uint256 safeTxGas,
        uint256 baseGas,
        uint256 gasPrice,
        address gasToken,
        address payable refundReceiver,
        bytes calldata signatures
    ) external payable returns (bool);
}

interface IJBCashOut {
    function cashOutTokensOf(
        address holder,
        uint256 projectId,
        uint256 cashOutCount,
        address tokenToReclaim,
        uint256 minTokensReclaimed,
        address payable beneficiary,
        bytes calldata metadata
    ) external returns (uint256);
    function TOKENS() external view returns (address);
}

interface IJBTokensView {
    function totalBalanceOf(address holder, uint256 projectId) external view returns (uint256);
}

/// @title TouchdownCloseoutFork
/// @notice Rehearses closing out the live Touchdown prize (DePrize 1) on a fork of
///         Arbitrum One: the deployed contracts, the real bets, and the two real
///         Safes, each transaction approved by as many signers as the Safe needs.
///         One test per possible winner, one for no winner, one for a cancellation,
///         and one for each step taken in the wrong order.
///         The signer runbook is docs/DEPRIZE_TOUCHDOWN_CLOSEOUT.md.
///
///         Runs on an Arbitrum fork (CI: `--fork-url 127.0.0.1:8546`) or with
///         DEPRIZE_FORK_RPC set. Skips elsewhere, and once Touchdown is no longer open.
contract TouchdownCloseoutForkTest is Test, Config {
    // Public addresses, as in ui/scripts/races/touchdown-public.json.
    DePrizeRegistry constant REGISTRY = DePrizeRegistry(0x5620749d0579ff08D0DD2389CF9040523DD7B8ea);
    DePrizeMint constant MINT = DePrizeMint(payable(0x1D58652aC8dF5dDc762F0D2b531BA3f178f67765));
    DePrizeRedeem constant REDEEM = DePrizeRedeem(payable(0x0aeB11c3527DBa0f1081c17C597582DF86E47F06));
    ILMSRMarketMaker constant MARKET = ILMSRMarketMaker(0x8dD77065A0934F3Cea5c7b8d58e9F5A966B1Da2d);
    IConditionalTokens constant CTF = IConditionalTokens(0x12DAC07Bf586E06a9bDa32c422864C8Fda43FA29);
    IWETH constant WETH = IWETH(0x82aF49447D8a07e3bd95BD0d56f35241523fBab1);
    ISafe constant EXECUTIVE_SAFE = ISafe(0xdFc31084ad3887076913e5d0759a27C65A3C5291);
    ISafe constant TREASURY_SAFE = ISafe(0xAF26a002d716508b7e375f1f620338442F5470c0);
    address constant MULTI_SEND_CALL_ONLY = 0x9641d764fc13c8B624c04430C7356C1C7C8102e2;

    uint256 constant ID = 1;
    uint256 constant JB_PROJECT = 87;
    uint256 constant SLOTS = 7;
    uint256 constant MARKET_SEED = 0.056 ether;
    address constant STRANGER = address(0x57A46E4);
    bytes32 constant QUESTION_ID = 0xd81ff517bc437933758e3679c1107fca6983ca98f2798926af562ab5bdf4b32e;
    bytes32 constant CONDITION_ID = 0x74903435e83c31673d67ceb23e243c99f4a95d0fe451ad2a62d5f4221ae532fa;

    DePrizeResolve resolveScript;
    bool enabled;
    uint256[] positionIds;
    /// @dev Every wallet with a bet when this was written (2027-01-01). Later
    ///      bettors are not listed; `_allHoldersKnown` says whether any exist.
    address[] holders;

    function setUp() public {
        string memory rpc = vm.envOr("DEPRIZE_FORK_RPC", string(""));
        if (bytes(rpc).length != 0) vm.createSelectFork(rpc);
        if (block.chainid != 42161 || address(REGISTRY).code.length == 0) return;
        if (REGISTRY.state(ID) != IDePrizeRegistry.DePrizeState.OPEN || REGISTRY.cancellationPending(ID)) return;
        if (MARKET.stage() != 0) return;
        enabled = true;

        resolveScript = new DePrizeResolve();
        for (uint256 i = 0; i < SLOTS; i++) {
            positionIds.push(CTF.getPositionId(address(WETH), CTF.getCollectionId(bytes32(0), CONDITION_ID, 1 << i)));
        }
        holders.push(0x69864C02847Ca377458FA6e20FfE378cc2e5140B);
        holders.push(0xf7871111f2AdcA0318a6c8910336b86aF3CD947d);
        holders.push(0x5894C92973FC2C402cf96225bB3a7B12070E733E);
        holders.push(0x6CEB5AEb2F2ACB6DA60bEc6fBa67b42f92223827);
        holders.push(0x749491dea6482Ec60C609ED3c0D6fcf3161aC41F);

        vm.setEnv("DEPRIZE_REGISTRY", vm.toString(address(REGISTRY)));
        vm.setEnv("DEPRIZE_ID", "1");
        vm.setEnv("DEPRIZE_QUESTION_ID", vm.toString(QUESTION_ID));
        vm.setEnv("DEPRIZE_ORACLE", vm.toString(address(TREASURY_SAFE)));
        vm.setEnv("DEPRIZE_MARKET", vm.toString(address(MARKET)));
    }

    modifier onTouchdown() {
        vm.skip(!enabled);
        _;
    }

    // ---------------------------------------------------------------------
    // The runbook, one test per outcome
    // ---------------------------------------------------------------------

    function testForkAstroboticWins() public onTouchdown {
        _closeOutWithWinner(0, 601);
    }

    function testForkIntuitiveMachinesWins() public onTouchdown {
        _closeOutWithWinner(1, 602);
    }

    function testForkFireflyWins() public onTouchdown {
        _closeOutWithWinner(2, 603);
    }

    function testForkBlueOriginWins() public onTouchdown {
        _closeOutWithWinner(3, 604);
    }

    function testForkCnsaWins() public onTouchdown {
        _closeOutWithWinner(4, 605);
    }

    function testForkIspaceWins() public onTouchdown {
        _closeOutWithWinner(5, 606);
    }

    function testForkSpaceXWins() public onTouchdown {
        _closeOutWithWinner(6, 24);
    }

    function testForkNoWinnerRefunds() public onTouchdown {
        _expectPrizePoolRefundBlocked();

        _lockAndPause();
        _exec(EXECUTIVE_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.settleNoWinner, (ID)));
        _reportAndPayEveryone(_equalPayouts());

        _refundPrizePoolShares();
    }

    function testForkCancellationRefunds() public onTouchdown {
        _exec(EXECUTIVE_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.announceCancellation, (ID)));
        assertFalse(REGISTRY.bettingOpen(ID), "no new bets through the site during the notice");

        // Terms 8.1: holders can still sell during the notice.
        address seller = holders[0];
        uint256 held = CTF.balanceOf(seller, positionIds[0]);
        if (held > 1) {
            uint256 wethBefore = WETH.balanceOf(seller);
            _sell(seller, 0, held / 2);
            assertGt(WETH.balanceOf(seller), wethBefore, "the sale paid");
        }

        // Before the seven days are up the whole batch fails, so the market stays open.
        (address[] memory to, bytes[] memory data) = _pauseAndCancel();
        _expectExecBatchReverts(EXECUTIVE_SAFE, to, data);
        assertEq(MARKET.stage(), 0, "still running");

        vm.warp(block.timestamp + REGISTRY.CANCELLATION_NOTICE());
        _execBatch(EXECUTIVE_SAFE, to, data);
        _reportAndPayEveryone(_equalPayouts());

        _refundPrizePoolShares();
    }

    // ---------------------------------------------------------------------
    // Steps taken in the wrong order, or by the wrong Safe
    // ---------------------------------------------------------------------

    function testForkWinnerCannotBeDeclaredBeforeLock() public onTouchdown {
        _expectExecReverts(EXECUTIVE_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.settleWinner, (ID, 601)));
    }

    function testForkTeamOffTheRosterCannotWin() public onTouchdown {
        _lockAndPause();
        _expectExecReverts(EXECUTIVE_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.settleWinner, (ID, 607)));
    }

    function testForkDeclaredWinnerIsFinal() public onTouchdown {
        _lockAndPause();
        _exec(EXECUTIVE_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.settleWinner, (ID, 601)));
        _expectExecReverts(EXECUTIVE_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.settleWinner, (ID, 602)));
        _expectExecReverts(EXECUTIVE_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.announceCancellation, (ID)));
    }

    /// @dev The Executive Safe owns everything else, so this is the easy mistake.
    function testForkExecutiveSafeCannotReport() public onTouchdown {
        _lockAndPause();
        _exec(EXECUTIVE_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.settleWinner, (ID, 601)));
        bytes memory report = abi.encodeCall(CTF.reportPayouts, (QUESTION_ID, _winnerPayouts(0)));
        _expectExecReverts(EXECUTIVE_SAFE, address(CTF), report);
        assertEq(CTF.payoutDenominator(CONDITION_ID), 0, "nothing reported");
    }

    function testForkTreasurySafeCannotRunTheMarketOrRegistry() public onTouchdown {
        _expectExecReverts(TREASURY_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.lock, (ID)));
        _expectExecReverts(TREASURY_SAFE, address(MARKET), abi.encodeCall(MARKET.pause, ()));
    }

    function testForkNothingToRedeemBeforeTheReport() public onTouchdown {
        _lockAndPause();
        _exec(EXECUTIVE_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.settleWinner, (ID, 601)));
        vm.expectRevert(abi.encodeWithSelector(DePrizeRedeem.NotResolved.selector, ID));
        vm.prank(holders[0]);
        REDEEM.redeem(ID);
    }

    function testForkReportIsFinal() public onTouchdown {
        _lockAndPause();
        _exec(EXECUTIVE_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.settleWinner, (ID, 601)));
        _exec(TREASURY_SAFE, address(CTF), abi.encodeCall(CTF.reportPayouts, (QUESTION_ID, _winnerPayouts(0))));
        bytes memory correction = abi.encodeCall(CTF.reportPayouts, (QUESTION_ID, _winnerPayouts(1)));
        _expectExecReverts(TREASURY_SAFE, address(CTF), correction);
    }

    /// @dev Nothing on chain compares the report with the declared winner. Only
    ///      the pre-flight script and the signers do.
    function testForkChainAcceptsAReportForTheWrongTeam() public onTouchdown {
        _lockAndPause();
        _exec(EXECUTIVE_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.settleWinner, (ID, 601)));
        _exec(TREASURY_SAFE, address(CTF), abi.encodeCall(CTF.reportPayouts, (QUESTION_ID, _winnerPayouts(1))));
        assertEq(REGISTRY.winningTeamId(ID), 601, "the registry says Astrobotic");
        assertEq(CTF.payoutNumerators(CONDITION_ID, 0), 0, "and its backers get nothing");
        assertEq(CTF.payoutNumerators(CONDITION_ID, 1), 1, "Intuitive Machines backers are paid instead");
    }

    function testForkScriptRefusesARunningMarket() public onTouchdown {
        _exec(EXECUTIVE_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.lock, (ID)));
        _exec(EXECUTIVE_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.settleWinner, (ID, 601)));
        vm.expectRevert(abi.encodeWithSelector(DePrizeResolve.MarketStillRunning.selector, address(MARKET)));
        resolveScript.run();
    }

    /// @dev Why the script refuses: `lock` closes betting on the site, but the
    ///      market itself keeps selling the winner below what it pays out.
    function testForkUnpausedMarketLosesItsSeedMoney() public onTouchdown {
        _exec(EXECUTIVE_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.lock, (ID)));
        _exec(EXECUTIVE_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.settleWinner, (ID, 601)));
        _exec(TREASURY_SAFE, address(CTF), abi.encodeCall(CTF.reportPayouts, (QUESTION_ID, _winnerPayouts(0))));
        _strangerBuysAstrobotic();
        _strangerCashesIn();
    }

    /// @dev Between touchdown and the vote, `pause` is the step that can be undone.
    ///      `lock` has no way back to open, so a landing that turns out not to
    ///      qualify would leave the prize unable to take another bet.
    function testForkPauseCanBeUndoneAndLockCannot() public onTouchdown {
        address holder = holders[0];
        uint256 amount = CTF.balanceOf(holder, positionIds[0]) / 2;

        _exec(EXECUTIVE_SAFE, address(MARKET), abi.encodeCall(MARKET.pause, ()));
        int256[] memory sell = new int256[](SLOTS);
        sell[0] = -int256(amount);
        vm.startPrank(holder);
        CTF.setApprovalForAll(address(MARKET), true);
        vm.expectRevert();
        MARKET.trade(sell, 0);
        vm.stopPrank();

        // The landing did not qualify: trading carries on.
        _exec(EXECUTIVE_SAFE, address(MARKET), abi.encodeCall(MARKET.resume, ()));
        _sell(holder, 0, amount);
        assertTrue(REGISTRY.bettingOpen(ID), "still taking bets");

        // It did qualify: the market is already paused, so `lock` goes alone. The
        // usual lock-and-pause batch fails, because a paused market cannot be paused.
        _exec(EXECUTIVE_SAFE, address(MARKET), abi.encodeCall(MARKET.pause, ()));
        (address[] memory to, bytes[] memory data) = _lockThenPause();
        _expectExecBatchReverts(EXECUTIVE_SAFE, to, data);
        _exec(EXECUTIVE_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.lock, (ID)));
        _expectExecReverts(EXECUTIVE_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.open, (ID)));
    }

    /// @dev The same trade works from the moment of touchdown until someone pauses
    ///      the market, even if the rest of the close-out is done correctly.
    function testForkMarketLeftRunningAfterALanding() public onTouchdown {
        _strangerBuysAstrobotic();
        _lockAndPause();
        _exec(EXECUTIVE_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.settleWinner, (ID, 601)));
        _exec(TREASURY_SAFE, address(CTF), abi.encodeCall(CTF.reportPayouts, (QUESTION_ID, _winnerPayouts(0))));
        _strangerCashesIn();
    }

    function testForkOtherPrizesKeepRunning() public onTouchdown {
        bool[] memory open = new bool[](REGISTRY.count() + 1);
        for (uint256 id = 2; id < open.length; id++) {
            open[id] = REGISTRY.bettingOpen(id);
        }
        _closeOutWithWinner(0, 601);
        for (uint256 id = 2; id < open.length; id++) {
            assertEq(REGISTRY.bettingOpen(id), open[id], "another prize changed state");
        }
    }

    // ---------------------------------------------------------------------
    // Runbook steps
    // ---------------------------------------------------------------------

    function _strangerBuysAstrobotic() internal {
        vm.deal(STRANGER, 1 ether);
        int256[] memory buy = new int256[](SLOTS);
        buy[0] = 0.1 ether;
        vm.startPrank(STRANGER);
        WETH.deposit{value: 1 ether}();
        IERC20(address(WETH)).approve(address(MARKET), 1 ether);
        MARKET.trade(buy, 0);
        vm.stopPrank();
    }

    function _strangerCashesIn() internal {
        uint256[] memory sets = new uint256[](1);
        sets[0] = 1;
        vm.prank(STRANGER);
        CTF.redeemPositions(address(WETH), bytes32(0), CONDITION_ID, sets);
        uint256 profit = WETH.balanceOf(STRANGER) - 1 ether;
        emit log_named_decimal_uint("risk-free profit for a stranger (ETH)", profit, 18);
        assertGt(profit, 0);
        assertLe(profit, MARKET_SEED, "never more than the seed money");
    }

    function _closeOutWithWinner(uint256 slot, uint256 teamId) internal {
        assertEq(REGISTRY.teamIds(ID)[slot], teamId, "roster order");
        _lockAndPause();
        _exec(EXECUTIVE_SAFE, address(REGISTRY), abi.encodeCall(REGISTRY.settleWinner, (ID, teamId)));
        _reportAndPayEveryone(_winnerPayouts(slot));
        // The prize pool stays with the prize when someone wins.
        _expectPrizePoolRefundBlocked();
    }

    function _lockAndPause() internal {
        (address[] memory to, bytes[] memory data) = _lockThenPause();
        _execBatch(EXECUTIVE_SAFE, to, data);
        assertFalse(REGISTRY.bettingOpen(ID), "betting closed");

        // Nobody can trade against a result that is about to be known.
        int256[] memory sell = new int256[](SLOTS);
        sell[0] = -1e12;
        vm.startPrank(holders[0]);
        CTF.setApprovalForAll(address(MARKET), true);
        vm.expectRevert();
        MARKET.trade(sell, 0);
        vm.stopPrank();
    }

    function _lockThenPause() internal pure returns (address[] memory to, bytes[] memory data) {
        to = new address[](2);
        data = new bytes[](2);
        (to[0], data[0]) = (address(REGISTRY), abi.encodeCall(REGISTRY.lock, (ID)));
        (to[1], data[1]) = (address(MARKET), abi.encodeCall(MARKET.pause, ()));
    }

    function _pauseAndCancel() internal pure returns (address[] memory to, bytes[] memory data) {
        to = new address[](2);
        data = new bytes[](2);
        (to[0], data[0]) = (address(MARKET), abi.encodeCall(MARKET.pause, ()));
        (to[1], data[1]) = (address(REGISTRY), abi.encodeCall(REGISTRY.cancel, (ID)));
    }

    /// @dev Everything after the result is on the registry: pre-flight script,
    ///      close, report, fees and inventory, then every bettor redeems.
    function _reportAndPayEveryone(uint256[] memory expected) internal {
        // The documented command. It reverts unless every check passes.
        resolveScript.run();
        (bytes32 cid, uint256[] memory payouts, bytes memory report) =
            resolveScript.buildReport(REGISTRY, CTF, ID, QUESTION_ID, address(TREASURY_SAFE));
        assertEq(cid, CONDITION_ID);
        assertEq(payouts, expected, "the script prints the vector in the runbook");

        uint256 sets = CTF.balanceOf(address(MARKET), positionIds[0]);
        for (uint256 i = 0; i < holders.length; i++) {
            sets += CTF.balanceOf(holders[i], positionIds[0]);
        }
        bool allKnown = _allHoldersKnown(sets);

        // Close hands the unsold positions to the Executive Safe.
        uint256[] memory inventory = new uint256[](SLOTS);
        for (uint256 i = 0; i < SLOTS; i++) {
            inventory[i] = CTF.balanceOf(address(MARKET), positionIds[i]);
        }
        _exec(EXECUTIVE_SAFE, address(MARKET), abi.encodeCall(MARKET.close, ()));
        assertEq(MARKET.stage(), 2, "closed");
        for (uint256 i = 0; i < SLOTS; i++) {
            assertEq(CTF.balanceOf(address(EXECUTIVE_SAFE), positionIds[i]), inventory[i], "inventory reached the Safe");
        }

        uint256 ctfBefore = WETH.balanceOf(address(CTF));
        _exec(TREASURY_SAFE, address(CTF), report);

        // Fees and inventory in one Executive Safe batch.
        uint256 fees = WETH.balanceOf(address(MARKET));
        uint256 safeBefore = WETH.balanceOf(address(EXECUTIVE_SAFE));
        uint256[] memory indexSets = new uint256[](SLOTS);
        for (uint256 i = 0; i < SLOTS; i++) {
            indexSets[i] = 1 << i;
        }
        address[] memory to = new address[](2);
        bytes[] memory data = new bytes[](2);
        (to[0], data[0]) = (address(MARKET), abi.encodeCall(MARKET.withdrawFees, ()));
        (to[1], data[1]) =
        (address(CTF), abi.encodeCall(CTF.redeemPositions, (address(WETH), bytes32(0), CONDITION_ID, indexSets)));
        _execBatch(EXECUTIVE_SAFE, to, data);
        uint256 toSafe = WETH.balanceOf(address(EXECUTIVE_SAFE)) - safeBefore;
        assertEq(toSafe, fees + _owed(inventory, expected), "the Safe gets the fees and its share");

        uint256 toBettors;
        for (uint256 i = 0; i < holders.length; i++) {
            toBettors += _redeem(holders[i], expected);
        }

        uint256 paid = ctfBefore - WETH.balanceOf(address(CTF));
        assertEq(paid, toBettors + toSafe - fees, "every wei that left was paid to a bettor or the Safe");
        if (allKnown) assertApproxEqAbs(paid, sets, SLOTS * (holders.length + 1), "nothing is left behind");

        emit log_named_decimal_uint("paid to bettors (ETH)", toBettors, 18);
        emit log_named_decimal_uint("back to the Executive Safe (WETH)", toSafe, 18);
    }

    function _redeem(address holder, uint256[] memory payouts) internal returns (uint256 paid) {
        uint256[] memory held = new uint256[](SLOTS);
        uint256 total;
        for (uint256 i = 0; i < SLOTS; i++) {
            held[i] = CTF.balanceOf(holder, positionIds[i]);
            total += held[i];
        }
        if (total == 0) return 0;

        uint256 owed = _owed(held, payouts);
        assertEq(REDEEM.previewRedeem(ID, holder), owed, "the site shows the right amount");
        uint256 before = holder.balance;
        vm.startPrank(holder);
        CTF.setApprovalForAll(address(REDEEM), true);
        REDEEM.redeem(ID);
        vm.stopPrank();
        paid = holder.balance - before;
        assertEq(paid, owed, "paid in ETH, to the wei");

        vm.expectRevert(abi.encodeWithSelector(DePrizeRedeem.NothingToRedeem.selector, ID, holder));
        vm.prank(holder);
        REDEEM.redeem(ID);
    }

    function _owed(uint256[] memory held, uint256[] memory payouts) internal pure returns (uint256 owed) {
        uint256 den;
        for (uint256 i = 0; i < SLOTS; i++) {
            den += payouts[i];
        }
        for (uint256 i = 0; i < SLOTS; i++) {
            owed += held[i] * payouts[i] / den;
        }
    }

    /// @dev Positions are made and destroyed in whole sets, so every outcome has the
    ///      same supply. If the known wallets plus the market reach one total on
    ///      all seven, no other wallet holds a position in only some of them.
    function _allHoldersKnown(uint256 sets) internal view returns (bool) {
        for (uint256 i = 1; i < SLOTS; i++) {
            uint256 supply = CTF.balanceOf(address(MARKET), positionIds[i]);
            for (uint256 j = 0; j < holders.length; j++) {
                supply += CTF.balanceOf(holders[j], positionIds[i]);
            }
            if (supply != sets) return false;
        }
        return true;
    }

    function _sell(address seller, uint256 slot, uint256 amount) internal {
        int256[] memory sell = new int256[](SLOTS);
        sell[slot] = -int256(amount);
        vm.startPrank(seller);
        CTF.setApprovalForAll(address(MARKET), true);
        MARKET.trade(sell, 0);
        vm.stopPrank();
    }

    // ---------------------------------------------------------------------
    // The 5% that went to the prize pool (Juicebox project 87)
    // ---------------------------------------------------------------------

    function _poolShare(address holder) internal view returns (IJBCashOut terminal, uint256 tokens) {
        terminal = IJBCashOut(address(MINT.jbTerminal()));
        tokens = IJBTokensView(terminal.TOKENS()).totalBalanceOf(holder, JB_PROJECT);
    }

    function _expectPrizePoolRefundBlocked() internal {
        (IJBCashOut terminal, uint256 tokens) = _poolShare(holders[0]);
        assertGt(tokens, 0, "a bettor holds prize pool tokens");
        vm.expectRevert("DePrize is active. Refunds are disabled.");
        vm.prank(holders[0]);
        terminal.cashOutTokensOf(holders[0], JB_PROJECT, tokens, JBConstants.NATIVE_TOKEN, 0, payable(holders[0]), "");
    }

    function _refundPrizePoolShares() internal {
        for (uint256 i = 0; i < holders.length; i++) {
            (IJBCashOut terminal, uint256 tokens) = _poolShare(holders[i]);
            if (tokens == 0) continue;
            uint256 before = holders[i].balance;
            vm.prank(holders[i]);
            terminal.cashOutTokensOf(
                holders[i], JB_PROJECT, tokens, JBConstants.NATIVE_TOKEN, 0, payable(holders[i]), ""
            );
            assertGt(holders[i].balance, before, "the 5% comes back in ETH");
            emit log_named_decimal_uint("prize pool share returned (ETH)", holders[i].balance - before, 18);
        }
    }

    // ---------------------------------------------------------------------
    // Payout vectors
    // ---------------------------------------------------------------------

    function _winnerPayouts(uint256 slot) internal pure returns (uint256[] memory payouts) {
        payouts = new uint256[](SLOTS);
        payouts[slot] = 1;
    }

    function _equalPayouts() internal pure returns (uint256[] memory payouts) {
        payouts = new uint256[](SLOTS);
        for (uint256 i = 0; i < SLOTS; i++) {
            payouts[i] = 1;
        }
    }

    // ---------------------------------------------------------------------
    // The real Safes, approved by exactly the number of signers each needs
    // ---------------------------------------------------------------------

    function _exec(ISafe safe, address to, bytes memory data) internal {
        bytes memory signatures = _approve(safe, to, data, 0);
        assertTrue(safe.execTransaction(to, 0, data, 0, 0, 0, 0, address(0), payable(0), signatures));
    }

    function _expectExecReverts(ISafe safe, address to, bytes memory data) internal {
        bytes memory signatures = _approve(safe, to, data, 0);
        // GS013: the Safe accepted the signatures and the call itself failed.
        vm.expectRevert("GS013");
        safe.execTransaction(to, 0, data, 0, 0, 0, 0, address(0), payable(0), signatures);
    }

    function _execBatch(ISafe safe, address[] memory to, bytes[] memory data) internal {
        bytes memory batch = _batch(to, data);
        bytes memory signatures = _approve(safe, MULTI_SEND_CALL_ONLY, batch, 1);
        assertTrue(safe.execTransaction(MULTI_SEND_CALL_ONLY, 0, batch, 1, 0, 0, 0, address(0), payable(0), signatures));
    }

    function _expectExecBatchReverts(ISafe safe, address[] memory to, bytes[] memory data) internal {
        bytes memory batch = _batch(to, data);
        bytes memory signatures = _approve(safe, MULTI_SEND_CALL_ONLY, batch, 1);
        vm.expectRevert("GS013");
        safe.execTransaction(MULTI_SEND_CALL_ONLY, 0, batch, 1, 0, 0, 0, address(0), payable(0), signatures);
    }

    function _batch(address[] memory to, bytes[] memory data) internal pure returns (bytes memory) {
        bytes memory packed;
        for (uint256 i = 0; i < to.length; i++) {
            packed = abi.encodePacked(packed, uint8(0), to[i], uint256(0), data[i].length, data[i]);
        }
        return abi.encodeWithSignature("multiSend(bytes)", packed);
    }

    function _approve(ISafe safe, address to, bytes memory data, uint8 operation)
        internal
        returns (bytes memory signatures)
    {
        bytes32 hash = safe.getTransactionHash(to, 0, data, operation, 0, 0, 0, address(0), address(0), safe.nonce());
        address[] memory owners = _sorted(safe.getOwners());
        uint256 threshold = safe.getThreshold();
        for (uint256 i = 0; i < threshold; i++) {
            vm.prank(owners[i]);
            safe.approveHash(hash);
            signatures = abi.encodePacked(signatures, bytes32(uint256(uint160(owners[i]))), bytes32(0), uint8(1));
        }
    }

    /// @dev The Safe wants signatures in ascending order of owner address.
    function _sorted(address[] memory a) internal pure returns (address[] memory) {
        for (uint256 i = 1; i < a.length; i++) {
            for (uint256 j = i; j > 0 && a[j] < a[j - 1]; j--) {
                (a[j], a[j - 1]) = (a[j - 1], a[j]);
            }
        }
        return a;
    }
}
