// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {Vesting} from "../src/Vesting.sol";
import {LaunchPadPayHook} from "../src/LaunchPadPayHook.sol";
import {DePrizeRegistry} from "../src/deprize/DePrizeRegistry.sol";
import {MockERC20} from "solmate/src/test/utils/mocks/MockERC20.sol";

/// @notice Reserved tokens stay in vesting for as long as a refund can be owed.
contract VestingRefundWindowTest is Test {
    uint256 constant PROJECT = 7;
    uint256 constant AMOUNT = 1000 ether;
    address constant BENEFICIARY = address(0xB1);

    MockERC20 token;
    Vesting vesting;
    LaunchPadPayHook hook;
    uint256 deadline;

    function setUp() public {
        vm.chainId(42161); // one-year cliff
        // Longer than the cliff, so vested tokens exist while refunds are possible.
        deadline = vm.getBlockTimestamp() + 500 days;
        token = new MockERC20("Mission", "MSN", 18);
        hook = new LaunchPadPayHook(
            100 ether, deadline, 30 days, address(0x51), address(0x52), address(this), address(0)
        );
        vesting = new Vesting(BENEFICIARY);
        vesting.setToken(address(token));
        vesting.setRefundWindow(address(hook), PROJECT);
        token.mint(address(vesting), AMOUNT);
    }

    function _expectHeld() internal {
        assertGt(vesting.vestedAmount(), 0);
        vm.prank(BENEFICIARY);
        vm.expectRevert(bytes("Refunds are still possible"));
        vesting.withdraw();
    }

    function _expectPaid() internal {
        uint256 vested = vesting.vestedAmount();
        assertGt(vested, 0);
        vm.prank(BENEFICIARY);
        vesting.withdraw();
        assertEq(token.balanceOf(BENEFICIARY), vested);
    }

    function _attachDePrize() internal returns (DePrizeRegistry registry, uint256 id) {
        registry = new DePrizeRegistry(address(this));
        uint256[] memory teams = new uint256[](2);
        teams[0] = 1;
        teams[1] = 2;
        id = registry.register(PROJECT, teams, deadline);
        registry.setCondition(id, keccak256("condition"));
        registry.open(id);
        hook.setDePrizeRegistry(address(registry));
    }

    function testMissionHoldsUntilTheRefundPeriodEnds() public {
        vm.warp(deadline - 1);
        _expectHeld();
        vm.warp(deadline + 30 days - 1);
        _expectHeld();
        vm.warp(deadline + 30 days);
        _expectPaid();
    }

    function testDePrizeHoldsWhileRunningPastTheDeadline() public {
        (DePrizeRegistry registry, uint256 id) = _attachDePrize();
        vm.warp(deadline + 60 days);
        _expectHeld();
        registry.lock(id);
        _expectHeld();
        registry.settleWinner(id, 2);
        _expectPaid();
    }

    function testDePrizeHoldsAfterNoWinner() public {
        (DePrizeRegistry registry, uint256 id) = _attachDePrize();
        vm.warp(deadline + 60 days);
        registry.lock(id);
        registry.settleNoWinner(id);
        skip(3650 days);
        _expectHeld();
    }

    function testDePrizeHoldsAfterCancellation() public {
        (DePrizeRegistry registry, uint256 id) = _attachDePrize();
        vm.warp(vm.getBlockTimestamp() + 400 days);
        registry.announceCancellation(id);
        skip(7 days);
        registry.cancel(id);
        _expectHeld();
    }

    function testDePrizeFollowsTheReplacementGeneration() public {
        (DePrizeRegistry registry, uint256 id) = _attachDePrize();
        vm.warp(vm.getBlockTimestamp() + 400 days);
        uint256[] memory teams = new uint256[](2);
        teams[0] = 1;
        teams[1] = 3;
        uint256 next = registry.supersede(id, teams, deadline + 90 days);
        _expectHeld();
        registry.setCondition(next, keccak256("condition2"));
        registry.open(next);
        registry.lock(next);
        registry.settleWinner(next, 3);
        _expectPaid();
    }

    function testVestingWithoutARefundWindowIsUnchanged() public {
        Vesting plain = new Vesting(BENEFICIARY);
        plain.setToken(address(token));
        token.mint(address(plain), AMOUNT);
        skip(366 days);
        vm.prank(BENEFICIARY);
        plain.withdraw();
        assertGt(token.balanceOf(BENEFICIARY), 0);
    }
}
