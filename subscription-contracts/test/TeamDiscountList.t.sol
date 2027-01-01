// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {TeamDiscountList} from "../src/TeamDiscountList.sol";

contract TeamDiscountListTest is Test {
    address operator = makeAddr("list-operator");
    address nonprofit = makeAddr("list-nonprofit");
    TeamDiscountList list = new TeamDiscountList(operator);

    function testAnEntryEndsByItself() public {
        assertFalse(list.isWhitelisted(nonprofit));
        vm.prank(operator);
        list.addNonprofit(nonprofit);
        vm.warp(block.timestamp + 30 days - 1);
        assertTrue(list.isWhitelisted(nonprofit));
        vm.warp(block.timestamp + 1);
        assertFalse(list.isWhitelisted(nonprofit));
    }

    function testTheOperatorCanRemoveAnEntry() public {
        vm.startPrank(operator);
        list.addNonprofit(nonprofit);
        list.removeNonprofit(nonprofit);
        vm.stopPrank();
        assertFalse(list.isWhitelisted(nonprofit));
    }

    function testOnlyTheOperatorChangesTheList() public {
        vm.expectRevert();
        list.addNonprofit(nonprofit);
        vm.expectRevert();
        list.removeNonprofit(nonprofit);
    }
}
