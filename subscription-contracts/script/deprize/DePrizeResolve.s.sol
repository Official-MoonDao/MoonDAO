// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "std/Script.sol";
import {IDePrizeRegistry} from "../../src/deprize/IDePrizeRegistry.sol";
import {IConditionalTokens} from "../../src/deprize/interfaces/IConditionalTokens.sol";
import {ILMSRMarketMaker} from "../../src/deprize/interfaces/ILMSRMarketMaker.sol";
import "base/Config.sol";

/// @title DePrizeResolve
/// @notice Read-only resolution pre-flight + Safe calldata builder. With the
///         multisig as the CTF oracle, `reportPayouts` must be submitted by the
///         Safe itself (the CTF derives the conditionId from `msg.sender`).
///         This script performs every consistency check that an on-chain
///         reporter would have enforced and prints the exact transaction for
///         the Safe — it never broadcasts anything.
///
/// Checks (any failure aborts):
///   1. registry state admits a report (SETTLED -> winner vector;
///      NO_WINNER/CANCELLED -> equal-payout vector; SUPERSEDED -> walk lineage
///      to the settling generation and map the winner onto this generation's
///      roster (named slot, else open-field slot, else 1/N));
///   2. the winner is one of the DePrize's outcome slots (or field/1N path);
///   3. keccak256(oracle, questionId, N) matches the registry's conditionId
///      (catches a wrong questionId, wrong oracle, or wrong slot count);
///   4. the condition has not already been reported;
///   5. DEPRIZE_MARKET (required) is the market bound to this DePrize, and it is
///      paused or closed and settles this exact condition. Reporting against a
///      LIVE market lets anyone trade the known outcome against treasury
///      inventory, so the script hard-aborts on a Running market;
///   6. a SUPERSEDED generation is reported only with the real winning team and
///      a stated Open Field team id (see `assertSupersededInputs`).
///
/// Usage:
///   DEPRIZE_REGISTRY=0x<registryProxy> DEPRIZE_ID=1 \
///   DEPRIZE_QUESTION_ID=0x... DEPRIZE_ORACLE=0x<safe> \
///   DEPRIZE_MARKET=0x<lmsrMarketMaker> \
///   [DEPRIZE_WINNING_ENTITY=<teamId> DEPRIZE_OPEN_FIELD=<teamId or 0>] \
///   forge script script/deprize/DePrizeResolve.s.sol --rpc-url $RPC
///
/// DEPRIZE_WINNING_ENTITY and DEPRIZE_OPEN_FIELD apply to SUPERSEDED
/// generations, where both are required. Set the first to the real winning
/// MoonDAOTeam id (not the field sentinel) and the second to THIS generation's
/// Open Field team id, or 0 if it has none. Read the id from this prize's own
/// roster file: the same team id can be a competitor in one prize and the Open
/// Field in another (docs/DEPRIZE_M4.md, "Open Field ids").
contract DePrizeResolve is Script, Config {
    error WrongState(uint256 deprizeId, IDePrizeRegistry.DePrizeState state);
    error WinnerNotFound(uint256 deprizeId, uint256 winningTeamId);
    error ConditionMismatch(bytes32 computed, bytes32 registered);
    error AlreadyReported(bytes32 conditionId, uint256 payoutDenominator);
    error MarketStillRunning(address market);
    error MarketConditionMismatch(bytes32 marketCondition, bytes32 expected);
    error LineageUnresolved(uint256 deprizeId);
    error OpenFieldNotOnRoster(uint256 deprizeId, uint256 openFieldTeamId);
    error WinningEntityRequired(uint256 deprizeId);
    error WinningEntityIsOpenField(uint256 openFieldTeamId);
    error SettlingGenerationUnresolved(uint256 tipDeprizeId, IDePrizeRegistry.DePrizeState state);

    /// @notice Abort if `market` is still tradable or settles a different
    ///         condition than the one about to be resolved.
    /// @dev LMSR stages: 0 = Running, 1 = Paused, 2 = Closed.
    function assertMarketHalted(ILMSRMarketMaker market, bytes32 conditionId) public view {
        bytes32 marketCondition = market.conditionIds(0);
        if (marketCondition != conditionId) revert MarketConditionMismatch(marketCondition, conditionId);
        if (market.stage() == 0) revert MarketStillRunning(address(market));
    }

    /// @notice Abort if a SUPERSEDED generation would be mapped from guessed
    ///         inputs. A tip settled on its Open Field records only that slot's
    ///         team id, which can be a different competitor on this roster.
    function assertSupersededInputs(
        IDePrizeRegistry registry,
        uint256 deprizeId,
        uint256 winningEntityTeamId,
        uint256 openFieldTeamId
    ) public view {
        if (registry.state(deprizeId) != IDePrizeRegistry.DePrizeState.SUPERSEDED) return;
        if (openFieldTeamId != 0 && !registry.isTeam(deprizeId, openFieldTeamId)) {
            revert OpenFieldNotOnRoster(deprizeId, openFieldTeamId);
        }
        // A refund terminal pays every slot equally, so it has no winner to name.
        if (registry.state(_tipOf(registry, deprizeId)) != IDePrizeRegistry.DePrizeState.SETTLED) return;
        if (winningEntityTeamId == 0) revert WinningEntityRequired(deprizeId);
        if (winningEntityTeamId == openFieldTeamId) revert WinningEntityIsOpenField(openFieldTeamId);
    }

    /// @notice Pure pre-flight: validates registry/CTF consistency and returns the
    ///         payout vector + `reportPayouts` calldata the oracle Safe must submit.
    /// @param winningEntityTeamId Real winning MoonDAOTeam id. For non-SUPERSEDED
    ///        states pass 0 to use `dp.winningTeamId`. For SUPERSEDED, pass the
    ///        entity that actually won (required when the settling generation
    ///        recorded a field-sentinel `winningTeamId`).
    /// @param openFieldTeamId This generation's Open Field team id (0 if none).
    ///        Used only on the SUPERSEDED path when the winning entity is not
    ///        on this generation's roster.
    function buildReport(
        IDePrizeRegistry registry,
        IConditionalTokens ctf,
        uint256 deprizeId,
        bytes32 questionId,
        address oracle,
        uint256 winningEntityTeamId,
        uint256 openFieldTeamId
    ) public view returns (bytes32 conditionId, uint256[] memory payouts, bytes memory callData) {
        IDePrizeRegistry.DePrize memory dp = registry.getDePrize(deprizeId);
        uint256 n = dp.teamIds.length;
        payouts = new uint256[](n);

        if (dp.state == IDePrizeRegistry.DePrizeState.SETTLED) {
            // Winner declared: [0,…,1,…,0] at the winner's outcome slot.
            bool found;
            for (uint256 i = 0; i < n; i++) {
                if (dp.teamIds[i] == dp.winningTeamId) {
                    payouts[i] = 1;
                    found = true;
                    break;
                }
            }
            if (!found) revert WinnerNotFound(deprizeId, dp.winningTeamId);
        } else if (
            dp.state == IDePrizeRegistry.DePrizeState.NO_WINNER
                || dp.state == IDePrizeRegistry.DePrizeState.CANCELLED
        ) {
            // Refund terminal: equal payout, every token redeems at 1/N (the
            // disclosed parimutuel refund).
            for (uint256 i = 0; i < n; i++) {
                payouts[i] = 1;
            }
        } else if (dp.state == IDePrizeRegistry.DePrizeState.SUPERSEDED) {
            _fillSupersededPayouts(registry, deprizeId, dp, payouts, winningEntityTeamId, openFieldTeamId);
        } else {
            revert WrongState(deprizeId, dp.state);
        }

        // The conditionId binds oracle + questionId + slot count; recomputing it
        // makes a wrong questionId/oracle/N unsubmittable.
        conditionId = ctf.getConditionId(oracle, questionId, n);
        if (conditionId != dp.ctfConditionId) revert ConditionMismatch(conditionId, dp.ctfConditionId);

        uint256 den = ctf.payoutDenominator(conditionId);
        if (den != 0) revert AlreadyReported(conditionId, den);

        callData = abi.encodeCall(IConditionalTokens.reportPayouts, (questionId, payouts));
    }

    /// @notice Backward-compatible overload — equivalent to
    ///         `buildReport(..., winningEntityTeamId=0, openFieldTeamId=0)`.
    function buildReport(
        IDePrizeRegistry registry,
        IConditionalTokens ctf,
        uint256 deprizeId,
        bytes32 questionId,
        address oracle
    ) public view returns (bytes32 conditionId, uint256[] memory payouts, bytes memory callData) {
        return buildReport(registry, ctf, deprizeId, questionId, oracle, 0, 0);
    }

    function _tipOf(IDePrizeRegistry registry, uint256 deprizeId) private view returns (uint256 tip) {
        tip = deprizeId;
        // Bound the walk so a corrupt lineage cannot OOG.
        for (uint256 i = 0; i < 64; i++) {
            uint256 next = registry.supersededBy(tip);
            if (next == 0) break;
            tip = next;
        }
    }

    /// @dev Walk `supersededBy` to the settling generation, resolve the winning
    ///      entity, then map onto this generation's roster:
    ///        1. named slot if the entity is on the roster;
    ///        2. else open-field slot if `openFieldTeamId` is on the roster;
    ///        3. else 1/N (fieldless legacy generation).
    function _fillSupersededPayouts(
        IDePrizeRegistry registry,
        uint256 deprizeId,
        IDePrizeRegistry.DePrize memory dp,
        uint256[] memory payouts,
        uint256 winningEntityTeamId,
        uint256 openFieldTeamId
    ) private view {
        uint256 tip = _tipOf(registry, deprizeId);
        if (tip == deprizeId) revert LineageUnresolved(deprizeId);

        IDePrizeRegistry.DePrize memory tipDp = registry.getDePrize(tip);
        if (
            tipDp.state != IDePrizeRegistry.DePrizeState.SETTLED
                && tipDp.state != IDePrizeRegistry.DePrizeState.NO_WINNER
                && tipDp.state != IDePrizeRegistry.DePrizeState.CANCELLED
        ) {
            revert SettlingGenerationUnresolved(tip, tipDp.state);
        }

        // Refund terminal on the tip → every older generation also 1/N.
        if (
            tipDp.state == IDePrizeRegistry.DePrizeState.NO_WINNER
                || tipDp.state == IDePrizeRegistry.DePrizeState.CANCELLED
        ) {
            for (uint256 i = 0; i < payouts.length; i++) {
                payouts[i] = 1;
            }
            return;
        }

        // Prefer an explicit entity (runbook records the real winner when the
        // tip settled via a field sentinel); fall back to the tip's recorded id.
        uint256 entity = winningEntityTeamId != 0 ? winningEntityTeamId : tipDp.winningTeamId;

        uint256 n = dp.teamIds.length;
        for (uint256 i = 0; i < n; i++) {
            if (dp.teamIds[i] == entity) {
                payouts[i] = 1;
                return;
            }
        }

        if (openFieldTeamId != 0) {
            for (uint256 i = 0; i < n; i++) {
                if (dp.teamIds[i] == openFieldTeamId) {
                    payouts[i] = 1;
                    return;
                }
            }
        }

        // Fieldless legacy generation — equal payout is the only honest answer.
        for (uint256 i = 0; i < n; i++) {
            payouts[i] = 1;
        }
    }

    function run() external {
        IDePrizeRegistry registry = IDePrizeRegistry(vm.envAddress("DEPRIZE_REGISTRY"));
        IConditionalTokens ctf =
            IConditionalTokens(vm.envOr("DEPRIZE_CTF", CONDITIONAL_TOKENS_ADDRESSES[block.chainid]));
        uint256 deprizeId = vm.envUint("DEPRIZE_ID");
        bytes32 questionId = vm.envBytes32("DEPRIZE_QUESTION_ID");
        address oracle = vm.envAddress("DEPRIZE_ORACLE");
        address market = vm.envAddress("DEPRIZE_MARKET");
        uint256 winningEntity = vm.envOr("DEPRIZE_WINNING_ENTITY", uint256(0));
        uint256 openField;
        if (registry.state(deprizeId) == IDePrizeRegistry.DePrizeState.SUPERSEDED) {
            openField = vm.envUint("DEPRIZE_OPEN_FIELD"); // required; 0 = this roster has none
            assertSupersededInputs(registry, deprizeId, winningEntity, openField);
        }

        (bytes32 conditionId, uint256[] memory payouts, bytes memory callData) =
            buildReport(registry, ctf, deprizeId, questionId, oracle, winningEntity, openField);

        assertMarketHalted(ILMSRMarketMaker(market), conditionId);
        console2.log("Market halted check: OK (stage != Running)", market);
        address marketOwner = ILMSRMarketMaker(market).owner();

        // `console2`, not `console`: the pinned forge-std `console` logs numbers under a
        // signature Foundry ignores, which left the payout list blank.
        console2.log("=== DePrize resolution (submit from the oracle Safe) ===");
        console2.log("DePrize id:   ", deprizeId);
        console2.log("Oracle (Safe):", oracle);
        console2.log("conditionId:");
        console2.logBytes32(conditionId);
        console2.log("Payout vector (check every team id against this prize's roster file):");
        uint256[] memory teams = registry.teamIds(deprizeId);
        for (uint256 i = 0; i < payouts.length; i++) {
            console2.log("  slot", i, "team", teams[i]);
            console2.log("    payout", payouts[i]);
        }
        console2.log("Safe transaction:");
        console2.log("  to:   ", address(ctf));
        console2.log("  value: 0");
        console2.log("  data:");
        console2.logBytes(callData);
        console2.log("Follow-up batch, submitted by the market owner:", marketOwner);
        if (marketOwner != oracle) {
            console2.log("NOTE: that is a different Safe from the oracle. The two cannot share one batch.");
        }
        console2.log("  market.close()        to:", market);
        console2.logBytes(abi.encodeCall(ILMSRMarketMaker.close, ()));
        console2.log("  market.withdrawFees() to:", market);
        console2.logBytes(abi.encodeCall(ILMSRMarketMaker.withdrawFees, ()));
        console2.log("  then route fees with script/deprize/DePrizeSweepFees.s.sol");
    }
}
