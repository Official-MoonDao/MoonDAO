// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {DePrizeVerify} from "../../script/deprize/DePrizeVerify.s.sol";

contract TwapStub {
    function getTWAP() external pure returns (uint256[] memory out) {
        out = new uint256[](1);
    }
}

contract StockStub {
    function stage() external pure returns (uint256) {
        return 0;
    }
}

/// @notice Which markets the launch checklist accepts.
contract DePrizeVerifyTest is Test {
    DePrizeVerify verify;

    function setUp() public {
        verify = new DePrizeVerify();
        vm.etch(verify.LMSR_WITH_TWAP_IMPLEMENTATION(), address(new TwapStub()).code);
    }

    function _clone(address implementation) internal returns (address market) {
        market = makeAddr("market");
        vm.etch(
            market,
            abi.encodePacked(hex"363d3d373d3d3d363d73", implementation, hex"5af43d82803e903d91602b57fd5bf3")
        );
    }

    function testAcceptsACloneOfTheFixedImplementation() public {
        assertTrue(verify.isKnownMarket(_clone(verify.LMSR_WITH_TWAP_IMPLEMENTATION())));
    }

    function testAcceptsAStockMarket() public {
        assertTrue(verify.isKnownMarket(address(new StockStub())));
    }

    function testRejectsAnyOtherMarketWithATwap() public {
        assertFalse(verify.isKnownMarket(_clone(address(new TwapStub()))));
        assertFalse(verify.isKnownMarket(address(new TwapStub())));
    }
}
