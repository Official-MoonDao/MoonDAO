// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {Origin} from "@layerzerolabs/oapp-evm/contracts/oapp/OApp.sol";
import {CitizenCheckout} from "../src/CitizenCheckout.sol";
import {CitizenCheckoutV3} from "../src/CitizenCheckoutV3.sol";
import {CrossChainCheckoutAdapter} from "../src/CrossChainCheckoutAdapter.sol";
import {CrossChainMinter} from "../src/CrossChainMinter.sol";
import {MockCitizen, MockERC20, MockSwapRouter, MockVe, MockWETH} from "./CitizenCheckout.t.sol";

contract MockEndpoint {
    function setDelegate(address) external {}
}

contract RejectsEth {}

abstract contract LzDelivery is Test {
    uint32 constant BASE_EID = 30184;

    function _payload(address to) internal pure returns (bytes memory) {
        return abi.encode(
            to, "Ada Lovelace", "bio", "ipfs://img", "Earth", "ada", "ada_l", "https://a.example", "public", "form-99"
        );
    }

    function _deliver(address endpoint, address minter, address source, address to, uint256 value) internal {
        vm.deal(endpoint, endpoint.balance + value);
        vm.prank(endpoint);
        CrossChainMinter(minter).lzReceive{value: value}(
            Origin(BASE_EID, bytes32(uint256(uint160(source))), 1), keccak256("guid"), _payload(to), address(0), ""
        );
    }
}

contract CrossChainCheckoutAdapterTest is LzDelivery {
    uint256 constant TREASURY = 0.027 ether;
    uint256 constant TOTAL = (TREASURY * 4) / 3;
    address constant BASE_MINTER = address(0xBA5E);

    MockCitizen citizen;
    MockERC20 mooney;
    MockSwapRouter router;
    CitizenCheckout checkout;
    MockEndpoint endpoint;
    CrossChainMinter minter;
    CrossChainCheckoutAdapter adapter;

    address buyer;

    function setUp() public {
        buyer = makeAddr("cross-chain-adapter-buyer");
        citizen = new MockCitizen();
        citizen.setPrice(TREASURY);
        MockWETH weth = new MockWETH();
        mooney = new MockERC20();
        router = new MockSwapRouter(weth, mooney);
        checkout = new CitizenCheckout(
            address(this), address(citizen), address(router), address(weth), address(mooney), address(new MockVe(mooney)), address(0), 10000
        );

        endpoint = new MockEndpoint();
        minter = new CrossChainMinter(address(endpoint), address(citizen));
        minter.setPeer(BASE_EID, bytes32(uint256(uint160(BASE_MINTER))));
        adapter = new CrossChainCheckoutAdapter(address(checkout), address(minter));
        minter.setCitizenAddress(address(adapter));
    }

    function testCrossChainMintPaysTheCheckoutTotal() public {
        _deliver(address(endpoint), address(minter), BASE_MINTER, buyer, TOTAL);
        assertEq(citizen.lastTo(), buyer);
        assertEq(citizen.lastValue(), TREASURY);
        assertEq(router.pulled(), TOTAL - TREASURY);
        assertEq(mooney.balanceOf(buyer), (TOTAL - TREASURY) * 1000);
        assertEq(buyer.balance, 0);
        assertEq(address(adapter).balance, 0);
        assertEq(address(minter).balance, 0);
    }

    function testExcessIsRefundedOnArbitrum() public {
        _deliver(address(endpoint), address(minter), BASE_MINTER, buyer, TOTAL + 0.001 ether);
        assertEq(citizen.lastTo(), buyer);
        assertEq(router.pulled(), TOTAL - TREASURY);
        assertEq(buyer.balance, 0.001 ether);
    }

    /// @dev The price rose a little after they paid on the other chain.
    function testAPaymentJustBelowThePriceIsRefunded() public {
        uint256 paid = TOTAL * 90 / 100 + 1;
        _deliver(address(endpoint), address(minter), BASE_MINTER, buyer, paid);
        assertEq(citizen.lastTo(), address(0));
        assertEq(router.pulled(), 0);
        assertEq(buyer.balance, paid);
    }

    /// @dev Anyone can execute a verified message with any amount of ETH. Far
    ///      below the price it reverts, so the message can still be used.
    function testAMessageWithoutItsPaymentRevertsAndStaysUsable() public {
        uint256[4] memory sent = [uint256(0), 1, TREASURY, TOTAL * 90 / 100 - 1];
        for (uint256 i = 0; i < sent.length; i++) {
            vm.deal(address(endpoint), sent[i]);
            vm.prank(address(endpoint));
            vm.expectRevert(abi.encodeWithSelector(CrossChainCheckoutAdapter.PaymentMissing.selector, TOTAL, sent[i]));
            minter.lzReceive{value: sent[i]}(
                Origin(BASE_EID, bytes32(uint256(uint160(BASE_MINTER))), 1), keccak256("guid"), _payload(buyer), address(0), ""
            );
        }
        _deliver(address(endpoint), address(minter), BASE_MINTER, buyer, TOTAL);
        assertEq(citizen.lastTo(), buyer);
    }

    function testCheckoutRevertIsRefunded() public {
        checkout.setPaused(true);
        _deliver(address(endpoint), address(minter), BASE_MINTER, buyer, TOTAL);
        assertEq(citizen.lastTo(), address(0));
        assertEq(buyer.balance, TOTAL);
        assertEq(address(adapter).balance, 0);
    }

    function testRejectedRefundRevertsSoTheMessageCanBeRetried() public {
        address rejecter = address(new RejectsEth());
        uint256 paid = TOTAL * 95 / 100;
        vm.deal(address(endpoint), paid);
        vm.prank(address(endpoint));
        vm.expectRevert(bytes("refund"));
        minter.lzReceive{value: paid}(
            Origin(BASE_EID, bytes32(uint256(uint160(BASE_MINTER))), 1), keccak256("guid"), _payload(rejecter), address(0), ""
        );
    }

    function testOnlyTheMinterCanMint() public {
        vm.deal(buyer, TOTAL);
        vm.prank(buyer);
        vm.expectRevert(bytes("minter"));
        adapter.mintTo{value: TOTAL}(buyer, "a", "", "", "", "", "", "", "public", "f");
    }
}

interface ICitizenNft {
    function balanceOf(address owner) external view returns (uint256);
}

/// @notice Replays a Base message into the deployed Arbitrum CrossChainMinter.
///         Runs only on an Arbitrum fork (`ARBITRUM_RPC_URL`).
contract CrossChainCheckoutAdapterForkTest is LzDelivery {
    address constant MINTER = 0x613B64AE4A5f5354bA15c9e5c988A6A32c14b6da;
    address constant BASE_MINTER = 0xe5709Bc44427DCEF81fF2F718DFc6A032fD23bbF;
    address constant CHECKOUT_V2 = 0xf4C5B94d830A64fC05b314fEfD722d70d8C97DD2;
    address constant CHECKOUT_V3 = 0xbcC06c84b17985593a42E256F922012782975d4A;
    address constant CITIZEN = 0x6E464F19e0fEF3DB0f3eF9FD3DA91A297DbFE002;
    address constant ENDPOINT = 0x1a44076050125825900e736c501f859c50fE728c;

    bool forkReady;
    address buyer;
    /// @dev The only checkout the NFT contract lets mint: V3 once its batch ran.
    address checkout;

    function setUp() public {
        string memory rpc = vm.envOr("ARBITRUM_RPC_URL", string(""));
        if (bytes(rpc).length != 0) vm.createSelectFork(rpc);
        forkReady = block.chainid == 42161 && MINTER.code.length > 0;
        buyer = makeAddr("cross-chain-citizen");
        checkout = CHECKOUT_V2;
        if (forkReady && CHECKOUT_V3.code.length > 0 && CitizenCheckoutV3(payable(CHECKOUT_V3)).yearPriceWei() > 0) {
            checkout = CHECKOUT_V3;
        }
    }

    function testForkCurrentPathReverts() public {
        if (!forkReady) return;
        uint256 treasury = CitizenCheckout(checkout).citizen().getRenewalPrice(buyer, 365 days);
        vm.deal(ENDPOINT, treasury);
        vm.prank(ENDPOINT);
        vm.expectRevert();
        CrossChainMinter(MINTER).lzReceive{value: treasury}(
            Origin(BASE_EID, bytes32(uint256(uint160(BASE_MINTER))), 1), keccak256("guid"), _payload(buyer), address(0), ""
        );
    }

    function testForkBaseMessageMintsThroughCheckout() public {
        if (!forkReady) return;
        CrossChainCheckoutAdapter adapter = new CrossChainCheckoutAdapter(checkout, MINTER);
        vm.prank(CrossChainMinter(MINTER).owner());
        CrossChainMinter(MINTER).setCitizenAddress(address(adapter));

        (, , uint256 total) = CitizenCheckout(checkout).quote(buyer, 365 days);
        uint256 gasBefore = gasleft();
        _deliver(ENDPOINT, MINTER, BASE_MINTER, buyer, total);
        emit log_named_uint("lzReceive gas", gasBefore - gasleft());

        assertEq(ICitizenNft(CITIZEN).balanceOf(buyer), 1);
        assertGt(CitizenCheckout(checkout).mooney().balanceOf(buyer), 0);
        assertEq(buyer.balance, 0);
        assertEq(address(adapter).balance, 0);
    }
}
