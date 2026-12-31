// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {JBPayHookSpecification} from "@nana-core-v5/structs/JBPayHookSpecification.sol";
import {IJBPayHook} from "@nana-core-v5/interfaces/IJBPayHook.sol";
import {IJBRulesets} from "@nana-core-v5/interfaces/IJBRulesets.sol";
import {JBRuleset} from "@nana-core-v5/structs/JBRuleset.sol";

import {JBBeforePayRecordedContext} from "@nana-core-v5/structs/JBBeforePayRecordedContext.sol";
import {JBBeforeCashOutRecordedContext} from "@nana-core-v5/structs/JBBeforeCashOutRecordedContext.sol";
import {JBCashOutHookSpecification} from "@nana-core-v5/structs/JBCashOutHookSpecification.sol";
import {IJBTerminalStore} from "@nana-core-v5/interfaces/IJBTerminalStore.sol";
import {IJBRulesetDataHook} from "@nana-core-v5/interfaces/IJBRulesetDataHook.sol";
import { JBConstants } from "@nana-core-v5/libraries/JBConstants.sol";

import {IDePrizeRegistry} from "./deprize/IDePrizeRegistry.sol";


// LaunchPadPayHook
//   • Stores minFundingRequired, fundingGoal and deadline.
//   • Holdes references to the IJBTerminalStore contract.
//   • A helper function (_totalFunding) to read total funding.
//   • An Ownable toggle (setFundingTurnedOff) for the fundingTurnedOff flag.
//   • The beforePayRecordedWith function manipulates the weight to change number
//     of tokens received per ETH based on the funding status.
//   • If `treasuryPayHook` is set, non-DePrize contributions forward 2.5% to it.
//
//   DePrize awareness (optional, backwards-compatible):
//   • If `deprizeRegistry` is unset (address(0)) or the project has no DePrize
//     attached (deprizeIdByJBProject == 0), every code path behaves exactly as
//     before. Live missions are unaffected.
//   • When a DePrize is attached, its on-chain lifecycle — not the immutable
//     `deadline`/`fundingGoal` — governs contributions and cashOut:
//       - non-terminal states: contributions allowed, cashOut (refunds) disabled
//         so the prize slice and betting collateral stay protected;
//       - refundable terminals (CANCELLED / NO_WINNER): cashOut re-enabled with
//         no expiry so the mission's token holders can reclaim their floor.
contract LaunchPadPayHook is IJBRulesetDataHook, Ownable {

    uint256 public immutable fundingGoal;
    uint256 public immutable deadline;
    uint256 public immutable refundPeriod;
    uint256 cashedOutCount;

    // fundingTurnedOff can be toggled by the owner.
    bool public fundingTurnedOff;
    bool public refundsEnabled;

    IJBTerminalStore public jbTerminalStore;
    IJBRulesets jbRulesets;

    /// @notice Optional DePrize source of truth. When unset, the hook behaves
    ///         exactly as the original (non-DePrize) LaunchPadPayHook.
    IDePrizeRegistry public deprizeRegistry;

    /// @notice Receives the 2.5% treasury fee. Zero disables the fee.
    address public immutable treasuryPayHook;

    event DePrizeRegistrySet(address indexed registry);

    /// @notice Thrown when attempting to change `deprizeRegistry` after it has
    ///         already been set. The assignment is a one-way latch.
    error DePrizeRegistryAlreadySet();

    constructor(
        uint256 _fundingGoal,
        uint256 _deadline,
        uint256 _refundPeriod,
        address _jbTerminalStoreAddress,
        address _jbRulesetAddress,
        address owner,
        address _treasuryPayHook
    ) Ownable(owner) {
        fundingGoal = _fundingGoal;
        deadline = _deadline;
        refundPeriod = _refundPeriod;
        jbTerminalStore = IJBTerminalStore(_jbTerminalStoreAddress);
        jbRulesets = IJBRulesets(_jbRulesetAddress);
        treasuryPayHook = _treasuryPayHook;
    }

    function setFundingTurnedOff(bool _fundingTurnedOff) external onlyOwner {
        fundingTurnedOff = _fundingTurnedOff;
    }

    function enableRefunds(bool _refundsEnabled) external onlyOwner {
        refundsEnabled = _refundsEnabled;
    }

    /// @notice Attach the DePrize registry that governs this hook's project.
    ///         Owner-gated and write-once: once set it can never be detached or
    ///         repointed. This is deliberate — the hook owner is the mission `to`
    ///         account (see MissionCreator), which is a different trust domain
    ///         from the registry admin. A mutable pointer would let that owner
    ///         drop the registry mid-campaign and bypass the DePrize cashOut lock
    ///         (re-opening refunds while bets/the prize slice are still live).
    function setDePrizeRegistry(address _registry) external onlyOwner {
        if (address(deprizeRegistry) != address(0)) revert DePrizeRegistryAlreadySet();
        require(_registry != address(0), "registry is zero");
        deprizeRegistry = IDePrizeRegistry(_registry);
        emit DePrizeRegistrySet(_registry);
    }

    /// @notice The DePrize id bound to `projectId`, or 0 when there is no DePrize
    ///         attached (or no registry configured). Id 0 means "original behavior".
    function _deprizeIdFor(uint256 projectId) internal view returns (uint256) {
        if (address(deprizeRegistry) == address(0)) return 0;
        return deprizeRegistry.deprizeIdByJBProject(projectId);
    }


    function _totalFunding(address terminal, uint256 projectId) internal view returns (uint256) {
        uint256 balance = jbTerminalStore.balanceOf(
            terminal,
            projectId,
            JBConstants.NATIVE_TOKEN
        );
        uint256 withdrawn = jbTerminalStore.usedPayoutLimitOf(
          address(terminal),
          projectId,
          JBConstants.NATIVE_TOKEN,
          2, // payout cycle
          uint32(uint160(JBConstants.NATIVE_TOKEN))
        );
        return balance + withdrawn;
    }

    function beforePayRecordedWith(JBBeforePayRecordedContext calldata context) external view override returns (uint256 weight, JBPayHookSpecification[] memory hookSpecifications) {
        if (fundingTurnedOff) {
            revert("Funding has been turned off.");
        }
        require(context.amount.token == JBConstants.NATIVE_TOKEN);

        uint256 deprizeId = _deprizeIdFor(context.projectId);
        if (deprizeId != 0) {
            // DePrize-governed: the registry lifecycle decides whether contributions
            // are open, not the immutable deadline/goal. Once a DePrize reaches any
            // terminal state, no new contributions are accepted.
            if (deprizeRegistry.isTerminal(deprizeId)) {
                revert("DePrize is closed to new contributions.");
            }
            return (context.weight, hookSpecifications);
        }

        uint256 currentFunding = _totalFunding(context.terminal, context.projectId);
        if (currentFunding < fundingGoal && block.timestamp >= deadline) {
            revert("Project funding deadline has passed and funding goal requirement has not been met.");
        }
        weight = context.weight;
        if (treasuryPayHook != address(0)) {
            // Mint on the 97.5% that stays: cash-out sizes supply as balance * ruleset weight.
            weight = (weight * 975) / 1000;
            hookSpecifications = new JBPayHookSpecification[](1);
            hookSpecifications[0] = JBPayHookSpecification({
                hook: IJBPayHook(treasuryPayHook),
                amount: (context.amount.value * 25) / 1000,
                metadata: ""
            });
        }
    }

    function beforeCashOutRecordedWith(JBBeforeCashOutRecordedContext calldata context) external view override
        returns (
        uint256 cashOutTaxRate,
        uint256 cashOutCount,
        uint256 totalSupply,
        JBCashOutHookSpecification[] memory hookSpecifications
    ){
        uint256 deprizeId = _deprizeIdFor(context.projectId);
        if (deprizeId != 0) {
            // DePrize-governed: cashOut is disabled for the whole active campaign so
            // the prize slice and betting collateral are protected, and re-enabled
            // (with no expiry window) only on a refundable terminal state.
            if (!deprizeRegistry.isRefundable(deprizeId)) {
                revert("DePrize is active. Refunds are disabled.");
            }
            uint256 deprizeFunding = _totalFunding(context.terminal, context.projectId);
            uint256 deprizeWeight = jbRulesets.getRulesetOf(context.projectId, context.rulesetId).weight;
            cashOutCount = context.cashOutCount;
            totalSupply = (deprizeFunding * deprizeWeight) / (2 * 1e18);
            return (cashOutTaxRate, cashOutCount, totalSupply, hookSpecifications);
        }

        uint256 currentFunding = _totalFunding(context.terminal, context.projectId);
        if (!refundsEnabled && currentFunding >= fundingGoal){
            revert("Project has passed funding goal requirement. Refunds are disabled.");
        }
        if (block.timestamp < deadline) {
            revert("Project funding deadline has not passed. Refunds are disabled.");
        }
        if (block.timestamp >= deadline + refundPeriod) {
            revert("Refund period has passed. Refunds are disabled.");
        }
        // Refund amount = currentFunds * (userTokenCount / currentTokenSupply)
        // Since reserved tokens are not eligible for refunds, and the reserve rate
        // is 50%, we need to divide the currentTokenSupply by 2.
        // context.totalSupply includes reserved tokens, so instead calculate the
        // totalSupply as currentFunding * rateTier1.
        uint256 weight = jbRulesets.getRulesetOf(context.projectId, context.rulesetId).weight;
        cashOutCount = context.cashOutCount;
        totalSupply = (currentFunding * weight) / (2 * 1e18);
    }

    function hasMintPermissionFor(uint256 projectId, JBRuleset memory ruleset, address addr) external view override returns (bool flag){
        return false;
    }

    /// @notice ERC165 support.
    function supportsInterface(bytes4 interfaceId) public view virtual override returns (bool) {
        return interfaceId == type(IJBRulesetDataHook).interfaceId;
    }

    /// @notice Whether contributors to `projectId` could still be owed a refund.
    ///         Reserved tokens stay in vesting while this is true, because refunds
    ///         are sized for contributor tokens only.
    ///         DePrize: true until a winner is settled. A cancelled or no-winner
    ///         prize refunds with no expiry, so it stays true.
    ///         Other missions: true until the refund period ends, whatever was
    ///         raised, because the owner can enable refunds until then.
    function refundsPossible(uint256 projectId) external view returns (bool) {
        uint256 deprizeId = _deprizeIdFor(projectId);
        if (deprizeId != 0) {
            return !deprizeRegistry.isTerminal(deprizeId) || deprizeRegistry.isRefundable(deprizeId);
        }
        return block.timestamp < deadline + refundPeriod;
    }

    // return a stage number based on what tier the project is in.
    function stage(address terminal, uint256 projectId) public view returns (uint256) {
        uint256 deprizeId = _deprizeIdFor(projectId);
        if (deprizeId != 0) {
            // Refundable terminal → refund stage (no expiry); otherwise the campaign
            // is active (or SETTLED, with the pool being spent by the Safe) and
            // cashOut stays disabled.
            if (deprizeRegistry.isRefundable(deprizeId)) {
                return 3; // Refund stage
            }
            return 1; // Active campaign — cashOut disabled
        }

        uint256 currentFunding = _totalFunding(terminal, projectId);
        if (currentFunding < fundingGoal || refundsEnabled) {
            if (block.timestamp >= deadline) {
                if (block.timestamp < deadline + refundPeriod) {
                    return 3; // Refund stage
                } else {
                    return 4; // Refund stage passed
                }
            } else {
                return 1; // Stage 1
            }
        } else {
            return 2; // Stage 2
        }
    }
}
