// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";

interface IMembership {
    function expiresAt(uint256 tokenId) external view returns (uint64);
    function ownerOf(uint256 tokenId) external view returns (address);
    function owner() external view returns (address);
    function moonDAOTreasury() external view returns (address);
    function pricePerSecond() external view returns (uint256);
    function setPricePerSecond(uint256 pricePerSecond) external;
    function getRenewalPrice(address owner, uint64 duration) external view returns (uint256);
}

interface ITeam is IMembership {
    function renewSubscription(address sender, uint256 tokenId, uint64 duration) external payable;
    function teamManagerHat(uint256 tokenId) external view returns (uint256);
    function isManager(uint256 tokenId, address sender) external view returns (bool);
}

interface ICheckout {
    function paused() external view returns (bool);
    function quote(address who, uint64 duration) external view returns (uint256 treasury, uint256 stake, uint256 total);
    function renew(uint256 tokenId, uint64 duration, uint256 minMooneyOut) external payable;
    function renewWithToken(uint256 tokenId, uint64 duration, uint256 minMooneyOut, address token, uint256 maxTokenIn)
        external;
}

interface ISafe {
    function nonce() external view returns (uint256);
    function getThreshold() external view returns (uint256);
    function getOwners() external view returns (address[] memory);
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
        uint256 nonce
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
        bytes memory signatures
    ) external payable returns (bool);
}

interface IHatsMint {
    function mintHat(uint256 hatId, address wearer) external returns (bool);
}

interface IToken {
    function balanceOf(address account) external view returns (uint256);
    function approve(address spender, uint256 amount) external;
}

/// @notice Renews real memberships on a fork of Arbitrum, against the contracts
///         the site uses. Prices are read from the chain, so a price change does
///         not break these. Skipped on any other chain.
///
///         forge test --match-path test/MembershipRenewalFork.t.sol \
///           --fork-url https://arb1.arbitrum.io/rpc
contract MembershipRenewalForkTest is Test {
    ITeam constant TEAM = ITeam(0xAB2C354eC32880C143e87418f80ACc06334Ff55F);
    IMembership constant CITIZEN = IMembership(0x6E464F19e0fEF3DB0f3eF9FD3DA91A297DbFE002);
    ICheckout constant CHECKOUT = ICheckout(0xf4C5B94d830A64fC05b314fEfD722d70d8C97DD2);
    IHatsMint constant HATS = IHatsMint(0x3bc1A0Ad72417f2d411118085256fC53CBdDd137);
    IToken constant MOONEY = IToken(0x1Fa56414549BdccBB09916f61f0A5827f779a85c);
    address constant USDC = 0xaf88d065e77c8cC2239327C5EDb3A432268e5831;
    address constant USDT = 0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9;

    uint64 constant YEAR = 365 days;
    uint256 constant TEAM_ID = 1;

    uint256 citizenId;
    address holder;

    function setUp() public {
        if (block.chainid != 42161 || address(CHECKOUT).code.length == 0 || CHECKOUT.paused()) {
            vm.skip(true);
            return;
        }
        // Any Citizen who pays. Members on the free list renew for nothing.
        for (uint256 id = 1; id < 60; id++) {
            address owner = CITIZEN.ownerOf(id);
            if (owner.code.length == 0 && CITIZEN.getRenewalPrice(owner, YEAR) > 0) {
                citizenId = id;
                holder = owner;
                break;
            }
        }
        require(holder != address(0), "no paying citizen");
    }

    /// The new time is added to what is left, or starts now once it has run out.
    function _expectedExpiry(IMembership nft, uint256 id, uint64 duration) internal view returns (uint64) {
        uint64 current = nft.expiresAt(id);
        return (current < block.timestamp ? uint64(block.timestamp) : current) + duration;
    }

    function _renewTeam(address payer, uint64 duration) internal {
        uint256 price = TEAM.getRenewalPrice(payer, duration);
        uint64 expected = _expectedExpiry(TEAM, TEAM_ID, duration);
        uint256 treasuryBefore = TEAM.moonDAOTreasury().balance;
        vm.deal(payer, price + 1);
        vm.prank(payer);
        TEAM.renewSubscription{value: price}(payer, TEAM_ID, duration);
        assertEq(payer.balance, 1, "payer is charged the quote");
        assertEq(TEAM.moonDAOTreasury().balance - treasuryBefore, price, "treasury gets all of it");
        assertEq(TEAM.expiresAt(TEAM_ID), expected, "expiry");
    }

    function _expireTeam() internal {
        uint256 ends = TEAM.expiresAt(TEAM_ID);
        vm.warp((ends < block.timestamp ? block.timestamp : ends) + 10 days);
    }

    function _expireCitizen() internal {
        uint256 ends = CITIZEN.expiresAt(citizenId);
        vm.warp((ends < block.timestamp ? block.timestamp : ends) + 10 days);
    }

    // --- Teams ---

    function testTeamRenewedByAnUnrelatedWallet() public {
        _renewTeam(makeAddr("stranger"), YEAR);
    }

    function testTeamRenewedForThreeYears() public {
        _renewTeam(makeAddr("stranger"), 3 * YEAR);
    }

    function testTeamRenewedAfterItExpired() public {
        _expireTeam();
        _renewTeam(makeAddr("stranger"), YEAR);
    }

    function testTeamRenewedByAManager() public {
        address manager = makeAddr("manager");
        uint256 managerHat = TEAM.teamManagerHat(TEAM_ID);
        vm.prank(TEAM.ownerOf(TEAM_ID));
        HATS.mintHat(managerHat, manager);
        assertTrue(TEAM.isManager(TEAM_ID, manager));
        _renewTeam(manager, YEAR);
    }

    /// Goes through the Safe's own signature check, with the real signers.
    function testTeamRenewedByItsOwnSafe() public {
        ISafe safe = ISafe(TEAM.ownerOf(TEAM_ID));
        uint256 price = TEAM.getRenewalPrice(address(safe), YEAR);
        uint64 expected = _expectedExpiry(TEAM, TEAM_ID, YEAR);
        vm.deal(address(safe), price);
        bytes memory data = abi.encodeCall(ITeam.renewSubscription, (address(safe), TEAM_ID, YEAR));
        bytes32 hash =
            safe.getTransactionHash(address(TEAM), price, data, 0, 0, 0, 0, address(0), address(0), safe.nonce());
        uint256 treasuryBefore = TEAM.moonDAOTreasury().balance;
        bytes memory signatures = _approve(safe, hash);
        assertTrue(
            safe.execTransaction(address(TEAM), price, data, 0, 0, 0, 0, address(0), payable(address(0)), signatures)
        );
        assertEq(address(safe).balance, 0);
        assertEq(TEAM.moonDAOTreasury().balance - treasuryBefore, price);
        assertEq(TEAM.expiresAt(TEAM_ID), expected);
    }

    function _approve(ISafe safe, bytes32 hash) internal returns (bytes memory signatures) {
        address[] memory owners = safe.getOwners();
        uint256 threshold = safe.getThreshold();
        // The Safe wants signers in ascending order.
        for (uint256 i; i < owners.length; i++) {
            for (uint256 j = i + 1; j < owners.length; j++) {
                if (owners[j] < owners[i]) (owners[i], owners[j]) = (owners[j], owners[i]);
            }
        }
        for (uint256 i; i < threshold; i++) {
            vm.prank(owners[i]);
            safe.approveHash(hash);
            signatures = abi.encodePacked(signatures, abi.encode(owners[i], uint256(0)), uint8(1));
        }
    }

    function testTeamQuoteFromBeforeAPriceRiseIsRefused() public {
        address payer = makeAddr("stranger");
        uint256 quoted = TEAM.getRenewalPrice(payer, YEAR);
        uint256 raised = TEAM.pricePerSecond() * 2;
        vm.prank(TEAM.owner());
        TEAM.setPricePerSecond(raised);
        uint64 before = TEAM.expiresAt(TEAM_ID);
        vm.deal(payer, quoted);
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSignature("InsufficientPayment()"));
        TEAM.renewSubscription{value: quoted}(payer, TEAM_ID, YEAR);
        assertEq(payer.balance, quoted, "nothing is charged");
        assertEq(TEAM.expiresAt(TEAM_ID), before);
    }

    /// Why the site reads the price again before it asks for the payment: the
    /// contract gives nothing back.
    function testTeamQuoteFromBeforeAPriceCutIsOverpaid() public {
        address payer = makeAddr("stranger");
        uint256 quoted = TEAM.getRenewalPrice(payer, YEAR);
        uint256 cut = TEAM.pricePerSecond() / 2;
        vm.prank(TEAM.owner());
        TEAM.setPricePerSecond(cut);
        uint64 before = TEAM.expiresAt(TEAM_ID);
        vm.deal(payer, quoted);
        vm.prank(payer);
        TEAM.renewSubscription{value: quoted}(payer, TEAM_ID, YEAR);
        assertEq(payer.balance, 0, "the difference is not refunded");
        assertEq(TEAM.expiresAt(TEAM_ID), before + YEAR, "and buys no extra time");
    }

    /// Why the site checks the end date again before a payment: a second one is accepted.
    function testASecondTeamPaymentAddsASecondYear() public {
        uint64 before = _expectedExpiry(TEAM, TEAM_ID, YEAR);
        _renewTeam(makeAddr("first"), YEAR);
        _renewTeam(makeAddr("second"), YEAR);
        assertEq(TEAM.expiresAt(TEAM_ID), before + YEAR);
    }

    // --- Citizens ---

    function _renewCitizen(uint64 duration) internal {
        (uint256 treasury, uint256 stake, uint256 total) = CHECKOUT.quote(holder, duration);
        uint64 expected = _expectedExpiry(CITIZEN, citizenId, duration);
        uint256 treasuryBefore = CITIZEN.moonDAOTreasury().balance;
        uint256 mooneyBefore = MOONEY.balanceOf(holder);
        vm.deal(holder, total + 1);
        vm.prank(holder);
        CHECKOUT.renew{value: total}(citizenId, duration, 1);
        assertEq(treasury + stake, total);
        assertEq(holder.balance, 1, "holder is charged the quote");
        assertEq(CITIZEN.moonDAOTreasury().balance - treasuryBefore, treasury, "treasury share");
        assertGt(MOONEY.balanceOf(holder), mooneyBefore, "the rest buys MOONEY");
        assertEq(CITIZEN.expiresAt(citizenId), expected, "expiry");
    }

    function _renewCitizenWith(address token, uint64 duration) internal {
        (uint256 treasury,,) = CHECKOUT.quote(holder, duration);
        uint64 expected = _expectedExpiry(CITIZEN, citizenId, duration);
        uint256 treasuryBefore = CITIZEN.moonDAOTreasury().balance;
        uint256 mooneyBefore = MOONEY.balanceOf(holder);
        // Far more than a renewal costs, so the change has to come back.
        uint256 budget = 5_000e6;
        deal(token, holder, budget);
        vm.startPrank(holder);
        IToken(token).approve(address(CHECKOUT), budget);
        CHECKOUT.renewWithToken(citizenId, duration, 1, token, budget);
        vm.stopPrank();
        assertGt(IToken(token).balanceOf(holder), 0, "change is refunded");
        assertLt(IToken(token).balanceOf(holder), budget);
        assertEq(IToken(token).balanceOf(address(CHECKOUT)), 0, "none stays in the checkout");
        assertEq(CITIZEN.moonDAOTreasury().balance - treasuryBefore, treasury, "treasury share");
        assertGt(MOONEY.balanceOf(holder), mooneyBefore, "the rest buys MOONEY");
        assertEq(CITIZEN.expiresAt(citizenId), expected, "expiry");
    }

    function testCitizenRenewedWithEth() public {
        _renewCitizen(YEAR);
    }

    function testCitizenRenewedWithEthForThreeYears() public {
        _renewCitizen(3 * YEAR);
    }

    function testCitizenRenewedWithEthAfterItExpired() public {
        _expireCitizen();
        _renewCitizen(YEAR);
    }

    function testCitizenRenewedWithEthForThreeYearsAfterItExpired() public {
        _expireCitizen();
        _renewCitizen(3 * YEAR);
    }

    function testCitizenRenewedWithUsdc() public {
        _renewCitizenWith(USDC, YEAR);
    }

    function testCitizenRenewedWithUsdcForThreeYears() public {
        _renewCitizenWith(USDC, 3 * YEAR);
    }

    function testCitizenRenewedWithUsdcAfterItExpired() public {
        _expireCitizen();
        _renewCitizenWith(USDC, YEAR);
    }

    function testCitizenRenewedWithUsdt() public {
        _renewCitizenWith(USDT, YEAR);
    }

    function testCitizenRenewedWithUsdtForThreeYears() public {
        _renewCitizenWith(USDT, 3 * YEAR);
    }

    function testCitizenRenewedWithUsdtAfterItExpired() public {
        _expireCitizen();
        _renewCitizenWith(USDT, YEAR);
    }

    function testCitizenQuoteFromBeforeAPriceRiseIsRefused() public {
        (,, uint256 quoted) = CHECKOUT.quote(holder, YEAR);
        uint256 raised = CITIZEN.pricePerSecond() * 2;
        vm.prank(CITIZEN.owner());
        CITIZEN.setPricePerSecond(raised);
        uint64 before = CITIZEN.expiresAt(citizenId);
        (,, uint256 required) = CHECKOUT.quote(holder, YEAR);
        vm.deal(holder, quoted);
        vm.prank(holder);
        vm.expectRevert(abi.encodeWithSignature("PaymentTooLow(uint256,uint256)", required, quoted));
        CHECKOUT.renew{value: quoted}(citizenId, YEAR, 1);
        assertEq(holder.balance, quoted, "nothing is charged");
        assertEq(CITIZEN.expiresAt(citizenId), before);
    }
}
