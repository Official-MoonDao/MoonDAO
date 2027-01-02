// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {IUnlockCallback} from "v4-core/src/interfaces/callback/IUnlockCallback.sol";
import {BalanceDelta, toBalanceDelta} from "v4-core/src/types/BalanceDelta.sol";
import {Currency} from "v4-core/src/types/Currency.sol";
import {PoolKey} from "v4-core/src/types/PoolKey.sol";
import {SwapParams} from "v4-core/src/types/PoolOperation.sol";
import {CitizenCheckoutV3, IMoonDAOCitizen, ISwapRouter, IVotingEscrow} from "../src/CitizenCheckoutV3.sol";
import {CheckoutDiscountList, IDiscountList} from "../src/CheckoutDiscountList.sol";
import {CrossChainCheckoutAdapter} from "../src/CrossChainCheckoutAdapter.sol";
import {Whitelist} from "../src/Whitelist.sol";
import {MockERC20, MockWETH, RejectsEth} from "./CitizenCheckoutV2.t.sol";

/// @dev The parts of MoonDAOCitizen that the checkout depends on, with its
///      rules: a price per second, 100% off for listed wallets, all ETH sent on
///      to the treasury, one token per wallet.
contract CitizenNft {
    uint256 public pricePerSecond;
    IDiscountList public discountList;
    address public treasury;
    uint256 public totalSupply;
    mapping(uint256 => address) public ownerOf;
    mapping(address => uint256) public balanceOf;
    mapping(address => uint256) public getOwnedToken;
    mapping(uint256 => uint256) public expiresAt;

    constructor(uint256 pricePerSecond_, IDiscountList list, address treasury_) {
        pricePerSecond = pricePerSecond_;
        discountList = list;
        treasury = treasury_;
    }

    function setPricePerSecond(uint256 value) external {
        pricePerSecond = value;
    }

    function setDiscountList(IDiscountList list) external {
        discountList = list;
    }

    function getRenewalPrice(address owner, uint64 duration) public view returns (uint256) {
        return discountList.isWhitelisted(owner) ? 0 : duration * pricePerSecond;
    }

    function give(address to, uint64 duration) public returns (uint256 tokenId) {
        require(balanceOf[to] == 0, "one each");
        tokenId = totalSupply++;
        ownerOf[tokenId] = to;
        balanceOf[to] = 1;
        getOwnedToken[to] = tokenId;
        expiresAt[tokenId] = block.timestamp + duration;
    }

    function mintTo(
        address to,
        string memory,
        string memory,
        string memory,
        string memory,
        string memory,
        string memory,
        string memory,
        string memory,
        string memory
    ) external payable returns (uint256) {
        require(msg.value >= getRenewalPrice(to, 365 days), "InsufficientPayment");
        payable(treasury).transfer(msg.value);
        return give(to, 365 days);
    }

    function renewSubscription(uint256 tokenId, uint64 duration) external payable {
        require(msg.value >= getRenewalPrice(ownerOf[tokenId], duration), "InsufficientPayment");
        payable(treasury).transfer(msg.value);
        uint256 from = expiresAt[tokenId] > block.timestamp ? expiresAt[tokenId] : block.timestamp;
        expiresAt[tokenId] = from + duration;
    }
}

/// @dev Swaps at 1 ETH = 1,600 USDC.
contract Router is ISwapRouter {
    MockWETH weth;

    constructor(MockWETH weth_) {
        weth = weth_;
    }

    function exactOutputSingle(ExactOutputSingleParams calldata p) external payable returns (uint256 amountIn) {
        amountIn = (p.amountOut * 1600e6 + 1e18 - 1) / 1e18;
        require(amountIn <= p.amountInMaximum, "too much in");
        MockERC20(p.tokenIn).transferFrom(msg.sender, address(this), amountIn);
        weth.mint(p.recipient, p.amountOut);
    }
}

/// @dev Uniswap v4's pool manager with one pool, at 1 ETH = 1000 MOONEY. Like the
///      real one it works only while unlocked, and wants to be paid in full for
///      what it gave by the end.
contract PoolManager {
    MockERC20 mooney;
    address hook;
    int256 owedEth;
    int256 owedMooney;
    bool unlocked;
    uint256 public ethIn;
    /// @dev The most ETH the pool can still swap.
    uint256 public depth = type(uint128).max;

    constructor(MockERC20 mooney_, address hook_) {
        mooney = mooney_;
        hook = hook_;
    }

    function setDepth(uint256 value) external {
        depth = value;
    }

    function unlock(bytes calldata data) external returns (bytes memory result) {
        require(!unlocked, "AlreadyUnlocked");
        unlocked = true;
        result = IUnlockCallback(msg.sender).unlockCallback(data);
        require(owedEth == 0 && owedMooney == 0, "CurrencyNotSettled");
        unlocked = false;
    }

    function swap(PoolKey memory key, SwapParams memory params, bytes calldata hookData) external returns (BalanceDelta) {
        require(unlocked, "ManagerLocked");
        require(Currency.unwrap(key.currency0) == address(0) && Currency.unwrap(key.currency1) == address(mooney), "pair");
        require(key.fee == 10_000 && key.tickSpacing == 200 && address(key.hooks) == hook, "another pool");
        require(params.zeroForOne && params.amountSpecified < 0 && hookData.length == 0, "swap");
        uint256 amount = uint256(-params.amountSpecified);
        if (amount > depth) amount = depth;
        owedEth += int256(amount);
        owedMooney -= int256(amount * 1000);
        return toBalanceDelta(-int128(int256(amount)), int128(int256(amount * 1000)));
    }

    function settle() external payable returns (uint256) {
        ethIn += msg.value;
        owedEth -= int256(msg.value);
        return msg.value;
    }

    function take(Currency currency, address to, uint256 amount) external {
        require(Currency.unwrap(currency) == address(mooney), "currency");
        owedMooney += int256(amount);
        mooney.mint(to, amount);
    }
}

/// @dev The rules of VotingEscrow.vy that matter here: only the owner of a
///      wallet opens its lock, with some MOONEY and until a whole week, and a
///      deposit takes the MOONEY from that wallet.
contract Ve is IVotingEscrow {
    MockERC20 mooney;
    mapping(address => uint256) public amounts;
    mapping(address => uint256) public ends;

    constructor(MockERC20 mooney_) {
        mooney = mooney_;
    }

    function create_lock(uint256 value, uint256 unlockTime) external {
        require(value > 0 && amounts[msg.sender] == 0, "Withdraw old tokens first");
        ends[msg.sender] = unlockTime / 1 weeks * 1 weeks;
        require(ends[msg.sender] > block.timestamp, "Can only lock until time in the future");
        _take(msg.sender, value);
    }

    function locked(address who) external view returns (int128, uint256) {
        return (int128(uint128(amounts[who])), ends[who]);
    }

    function deposit_for(address who, uint256 value) external {
        require(value > 0 && amounts[who] > 0, "No existing lock found");
        require(ends[who] > block.timestamp, "Cannot add to expired lock. Withdraw");
        _take(who, value);
    }

    function _take(address who, uint256 value) internal {
        mooney.transferFrom(who, address(this), value);
        amounts[who] += value;
    }
}

/// @dev A referrer that tries to renew itself for free while it is being paid.
contract GreedyReferrer {
    CitizenNft nft;
    bool public tried;
    bool public renewed;

    constructor(CitizenNft nft_) {
        nft = nft_;
    }

    receive() external payable {
        tried = true;
        try nft.renewSubscription(nft.getOwnedToken(address(this)), 365 days) {
            renewed = true;
        } catch {}
    }
}

contract GasBurner {
    receive() external payable {
        while (true) {}
    }
}

/// @dev Calls back into the checkout whenever it is sent ETH, as a referrer that
///      is being paid or as a buyer that is being refunded, and then returns as
///      much data as its gas allows.
contract Reentrant {
    CitizenCheckoutV3 checkout;
    uint256 token;
    bool bomb;
    uint256 public calls;
    uint256 public reentered;

    constructor(CitizenCheckoutV3 checkout_, uint256 token_, bool bomb_) {
        checkout = checkout_;
        token = token_;
        bomb = bomb_;
    }

    function renew(uint256 value, uint256 sent) external {
        token = value;
        checkout.renew{value: sent}(value, 365 days, 1, address(0));
    }

    receive() external payable {
        calls++;
        uint256 price = address(this).balance;
        CitizenCheckoutV3.Profile memory p;
        p.to = address(0xBEEF);
        try checkout.renew{value: price}(token, 365 days, 1, address(0)) {
            reentered++;
        } catch {}
        try checkout.mint{value: price}(p, 1, address(this)) {
            reentered++;
        } catch {}
        try checkout.mintSponsored{value: price}(p, 0, 1) {
            reentered++;
        } catch {}
        if (bomb) {
            assembly {
                return(0, 120000)
            }
        }
    }
}

contract CitizenCheckoutV3Test is Test {
    uint64 constant YEAR = 365 days;
    // $99, $25 and $25 at $1,600 per ETH, rounded to easy numbers.
    uint256 constant PRICE = 0.062 ether;
    uint256 constant MOONEY_SHARE = 0.0156 ether;
    uint256 constant REFERRAL = 0.0156 ether;
    uint256 constant NFT_PER_SECOND = 856165313;
    uint256 constant OLD_TREASURY = NFT_PER_SECOND * 365 days;
    uint256 constant OLD_TOTAL = (OLD_TREASURY * 4) / 3;

    Whitelist invites;
    CitizenNft nft;
    MockWETH weth;
    MockERC20 mooney;
    MockERC20 usdc;
    Router router;
    PoolManager pool;
    address feeHook = makeAddr("v3-fee-hook");
    Ve ve;
    CitizenCheckoutV3 checkout;

    address treasury = makeAddr("v3-treasury");
    address sponsor = makeAddr("v3-sponsor");
    address member = makeAddr("v3-existing-member"); // token 0, before V3
    address referrer = makeAddr("v3-referrer"); // token 1, before V3
    address buyer = makeAddr("v3-buyer");

    function setUp() public {
        invites = new Whitelist();
        nft = new CitizenNft(NFT_PER_SECOND, IDiscountList(address(invites)), treasury);
        nft.give(member, YEAR);
        nft.give(referrer, YEAR);
        weth = new MockWETH();
        mooney = new MockERC20();
        usdc = new MockERC20();
        router = new Router(weth);
        pool = new PoolManager(mooney, feeHook);
        ve = new Ve(mooney);
        checkout = new CitizenCheckoutV3(
            address(this), address(nft), address(router), address(weth), address(mooney), address(ve), sponsor, address(pool), feeHook
        );
        checkout.setPaymentToken(address(usdc), 500);
        checkout.setAmounts(PRICE, MOONEY_SHARE, REFERRAL);
        vm.deal(address(weth), 100 ether);
        for (uint256 i = 0; i < 3; i++) {
            vm.deal([member, buyer, sponsor][i], 10 ether);
        }
        vm.deal(treasury, 0);
        vm.deal(referrer, 0);
    }

    function _profile(address to) internal pure returns (CitizenCheckoutV3.Profile memory) {
        return CitizenCheckoutV3.Profile(to, "Ada", "bio", "ipfs://img", "Earth", "ada", "ada_l", "https://a.example", "public", "f");
    }

    function _mint(address to, address ref) internal returns (uint256) {
        vm.prank(to);
        return checkout.mint{value: PRICE}(_profile(to), 1, ref);
    }

    function _assertSplit(uint256 toTreasury, uint256 toMooney, uint256 toReferrer) internal view {
        assertEq(treasury.balance, toTreasury, "treasury");
        assertEq(pool.ethIn(), toMooney, "mooney");
        assertEq(referrer.balance, toReferrer, "referrer");
        assertEq(address(checkout).balance, 0, "stranded ETH");
        assertEq(mooney.balanceOf(address(checkout)), _held(buyer) + _held(member) + _held(referrer), "stranded MOONEY");
    }

    function _held(address who) internal view returns (uint256 amount) {
        (amount,) = checkout.held(who);
    }

    /// @dev All MOONEY that is this citizen's and not in a lock.
    function _mooneyOf(address who) internal view returns (uint256) {
        return mooney.balanceOf(who) + _held(who);
    }

    /// @dev What the site asks a citizen to do: approve, then open a lock with
    ///      the MOONEY in the wallet.
    function _openLock(address who, uint256 duration) internal {
        vm.startPrank(who);
        mooney.approve(address(ve), type(uint256).max);
        ve.create_lock(mooney.balanceOf(who), block.timestamp + duration);
        vm.stopPrank();
    }

    // ----- New citizens -----

    function testMintSplitsThePrice() public {
        uint256 id = _mint(buyer, address(0));
        _assertSplit(PRICE - MOONEY_SHARE, MOONEY_SHARE, 0);
        assertEq(_mooneyOf(buyer), MOONEY_SHARE * 1000);
        assertEq(nft.ownerOf(id), buyer);
        assertFalse(checkout.settling());
    }

    function testAReferralComesOutOfTheTreasuryShareNotTheMooney() public {
        uint256 id = _mint(buyer, referrer);
        _assertSplit(PRICE - MOONEY_SHARE - REFERRAL, MOONEY_SHARE, REFERRAL);
        assertEq(_mooneyOf(buyer), MOONEY_SHARE * 1000);
        assertEq(checkout.referrerOf(id), referrer);
        assertEq(checkout.referralEarnings(referrer), REFERRAL);
    }

    function testAnInvalidReferrerIsPaidNothingAndBlocksNothing() public {
        _mint(buyer, makeAddr("v3-not-a-citizen"));
        _assertSplit(PRICE - MOONEY_SHARE, MOONEY_SHARE, 0);
        address self = makeAddr("v3-self");
        vm.deal(self, 1 ether);
        uint256 id = _mint(self, self);
        assertEq(checkout.referrerOf(id), address(0));
        assertEq(self.balance, 1 ether - PRICE);
    }

    function testAReferrerWhoPaysForTheMintEarnsNothing() public {
        vm.deal(referrer, PRICE);
        vm.prank(referrer);
        checkout.mint{value: PRICE}(_profile(buyer), 1, referrer);
        _assertSplit(PRICE - MOONEY_SHARE, MOONEY_SHARE, 0);
    }

    function testAReferrerThatCannotBePaidForfeitsToTheMooney() public {
        address[2] memory bad = [address(new RejectsEth()), address(new GasBurner())];
        for (uint256 i = 0; i < 2; i++) {
            nft.give(bad[i], YEAR);
            address to = makeAddr(i == 0 ? "v3-a" : "v3-b");
            vm.deal(to, PRICE);
            uint256 before = gasleft();
            uint256 id = _mint(to, bad[i]);
            assertLt(before - gasleft(), 1_500_000);
            assertEq(_mooneyOf(to), (MOONEY_SHARE + REFERRAL) * 1000);
            assertEq(checkout.referrerOf(id), address(0));
            assertEq(checkout.referralEarnings(bad[i]), 0);
        }
    }

    function testEthAboveThePriceIsRefunded() public {
        vm.prank(buyer);
        checkout.mint{value: 1 ether}(_profile(buyer), 1);
        assertEq(buyer.balance, 10 ether - PRICE);
        _assertSplit(PRICE - MOONEY_SHARE, MOONEY_SHARE, 0);
    }

    function testUnderpaymentReverts() public {
        vm.prank(buyer);
        vm.expectRevert(abi.encodeWithSelector(CitizenCheckoutV3.PaymentTooLow.selector, PRICE, OLD_TOTAL));
        checkout.mint{value: OLD_TOTAL}(_profile(buyer), 1);
    }

    function testZeroMinimumMooneyReverts() public {
        vm.prank(buyer);
        vm.expectRevert(CitizenCheckoutV3.Slippage.selector);
        checkout.mint{value: PRICE}(_profile(buyer), 0);
    }

    function testStablecoinMintSplitsTheSame() public {
        usdc.mint(buyer, 150e6);
        vm.startPrank(buyer);
        usdc.approve(address(checkout), 150e6);
        checkout.mintWithToken(_profile(buyer), 1, referrer, address(usdc), 150e6);
        vm.stopPrank();
        _assertSplit(PRICE - MOONEY_SHARE - REFERRAL, MOONEY_SHARE, REFERRAL);
        assertEq(usdc.balanceOf(buyer), 150e6 - 99.2e6);
        assertEq(usdc.balanceOf(address(checkout)), 0);
    }

    /// The checkout encodes the profile by hand. Every byte of the call must
    /// match what the compiler would send, for any length of each field.
    function testFuzzTheWholeProfileReachesTheNftContract(uint8[9] memory lengths) public {
        string[9] memory f;
        for (uint256 i = 0; i < 9; i++) {
            bytes memory field = new bytes(lengths[i]);
            for (uint256 j = 0; j < field.length; j++) {
                field[j] = bytes1(uint8(0x41 + ((i * 7 + j) % 50)));
            }
            f[i] = string(field);
        }
        CitizenCheckoutV3.Profile memory profile =
            CitizenCheckoutV3.Profile(buyer, f[0], f[1], f[2], f[3], f[4], f[5], f[6], f[7], f[8]);
        // A struct with text in it encodes as an offset, then the arguments.
        bytes memory encoded = abi.encode(profile);
        bytes memory expected = new bytes(encoded.length - 32);
        for (uint256 i = 0; i < expected.length; i++) {
            expected[i] = encoded[i + 32];
        }
        vm.expectCall(
            address(nft), PRICE - MOONEY_SHARE, abi.encodePacked(IMoonDAOCitizen.mintTo.selector, expected)
        );
        vm.prank(buyer);
        checkout.mint{value: PRICE}(profile, 1, address(0));
    }

    // ----- The citizen's MOONEY -----

    uint256 constant BOUGHT = MOONEY_SHARE * 1000;

    /// @dev Nobody can spend the MOONEY on the day they buy it, except the one
    ///      that opens a lock.
    function testANewCitizensMooneyWaitsForTheirLock() public {
        vm.expectEmit(address(checkout));
        emit CitizenCheckoutV3.MooneyHeld(buyer, BOUGHT, BOUGHT - 1 ether, block.timestamp + YEAR);
        _mint(buyer, address(0));
        assertEq(mooney.balanceOf(buyer), 1 ether);
        (uint192 amount, uint64 releaseAt) = checkout.held(buyer);
        assertEq(amount, BOUGHT - 1 ether);
        assertEq(releaseAt, block.timestamp + YEAR);
        assertEq(mooney.balanceOf(address(checkout)), amount);

        // The site's three steps. Afterwards every bit of it is locked.
        _openLock(buyer, YEAR);
        vm.expectEmit(address(checkout));
        emit CitizenCheckoutV3.Stake(buyer, BOUGHT - 1 ether, true);
        vm.prank(buyer);
        checkout.lockHeldMooney();
        assertEq(ve.amounts(buyer), BOUGHT);
        assertEq(_mooneyOf(buyer), 0);
        assertEq(mooney.balanceOf(address(checkout)), 0);

        vm.prank(buyer);
        vm.expectRevert(CitizenCheckoutV3.NothingHeld.selector);
        checkout.lockHeldMooney();
    }

    function testAWalletThatHasMooneyGetsNoSeed() public {
        mooney.mint(buyer, 1 ether);
        _mint(buyer, address(0));
        assertEq(mooney.balanceOf(buyer), 1 ether);
        assertEq(_held(buyer), BOUGHT);
    }

    function testALongEnoughLockWithAnApprovalIsToppedUpAtOnce() public {
        mooney.mint(buyer, 5 ether);
        _openLock(buyer, YEAR);
        vm.expectEmit(address(checkout));
        emit CitizenCheckoutV3.Stake(buyer, BOUGHT, true);
        _mint(buyer, address(0));
        assertEq(ve.amounts(buyer), BOUGHT + 5 ether);
        assertEq(_mooneyOf(buyer), 0);
    }

    /// @dev MOONEY held from before a lock was opened goes in with the next purchase.
    function testARenewalAlsoLocksWhatWasHeld() public {
        uint256 id = _mint(buyer, address(0));
        _openLock(buyer, YEAR);
        vm.prank(buyer);
        checkout.renew{value: PRICE}(id, YEAR, 1, address(0));
        assertEq(ve.amounts(buyer), 2 * BOUGHT);
        assertEq(_mooneyOf(buyer), 0);
    }

    function testALockWithoutTheApprovalKeepsItHeld() public {
        mooney.mint(buyer, 5 ether);
        _openLock(buyer, YEAR);
        vm.prank(buyer);
        mooney.approve(address(ve), 1 ether);
        _mint(buyer, address(0));
        // The failed deposit took the transfer before it back too.
        assertEq(mooney.balanceOf(buyer), 1 ether);
        assertEq(_held(buyer), BOUGHT - 1 ether);
        assertEq(ve.amounts(buyer), 5 ether);
    }

    /// @dev Otherwise a one-week lock would be a way to spend it in a week.
    function testAShortLockIsNotEnough() public {
        mooney.mint(buyer, 5 ether);
        _openLock(buyer, YEAR - 3 weeks);
        _mint(buyer, address(0));
        assertEq(ve.amounts(buyer), 5 ether);
        uint256 end = ve.ends(buyer);
        vm.prank(buyer);
        vm.expectRevert(abi.encodeWithSelector(CitizenCheckoutV3.LockTooShort.selector, end, block.timestamp + YEAR));
        checkout.lockHeldMooney();
        assertEq(_mooneyOf(buyer), BOUGHT);
    }

    function testAfterAYearItCanBeTakenOutUnlocked() public {
        _mint(buyer, address(0));
        (, uint64 releaseAt) = checkout.held(buyer);
        vm.warp(releaseAt - 1);
        vm.prank(buyer);
        vm.expectRevert(abi.encodeWithSelector(CitizenCheckoutV3.StillHeld.selector, releaseAt));
        checkout.releaseHeldMooney();
        vm.warp(releaseAt);
        vm.expectEmit(address(checkout));
        emit CitizenCheckoutV3.MooneyReleased(buyer, BOUGHT - 1 ether);
        vm.startPrank(buyer);
        checkout.releaseHeldMooney();
        assertEq(mooney.balanceOf(buyer), BOUGHT);
        vm.expectRevert(CitizenCheckoutV3.NothingHeld.selector);
        checkout.releaseHeldMooney();
    }

    /// @dev An early renewal moves the date by its share, not by a whole year.
    function testASecondPurchaseAveragesTheDate() public {
        uint256 id = _mint(buyer, address(0));
        (uint192 first, uint64 firstDate) = checkout.held(buyer);
        vm.warp(block.timestamp + 300 days);
        vm.prank(buyer);
        checkout.renew{value: PRICE}(id, YEAR, 1, address(0));
        (uint192 amount, uint64 releaseAt) = checkout.held(buyer);
        assertEq(amount, first + BOUGHT);
        uint256 secondDate = block.timestamp + YEAR;
        assertApproxEqAbs(releaseAt, (uint256(first) * firstDate + BOUGHT * secondDate) / amount, 1);
        assertGt(releaseAt, firstDate);
        assertLt(releaseAt, secondDate);
    }

    /// @dev Paying for someone else's year cannot hold their MOONEY for long:
    ///      it only adds to it, and waits a year from now at the most.
    function testFuzzTheDateIsNeverMoreThanAYearAway(uint32[6] memory waits) public {
        uint256 id = _mint(buyer, address(0));
        vm.deal(member, 100 ether);
        for (uint256 i = 0; i < waits.length; i++) {
            vm.warp(block.timestamp + bound(waits[i], 0, 200 days));
            uint256 before = _mooneyOf(buyer);
            vm.prank(member);
            checkout.renew{value: PRICE}(id, YEAR, 1, address(0));
            (, uint64 releaseAt) = checkout.held(buyer);
            assertLe(releaseAt, block.timestamp + YEAR);
            assertEq(_mooneyOf(buyer), before + BOUGHT);
        }
    }

    function testOnlyTheCitizenCanMoveTheirMooney() public {
        _mint(buyer, address(0));
        uint256 mine = _held(buyer);
        vm.startPrank(member);
        vm.expectRevert(CitizenCheckoutV3.NothingHeld.selector);
        checkout.lockHeldMooney();
        vm.expectRevert(CitizenCheckoutV3.NothingHeld.selector);
        checkout.releaseHeldMooney();
        vm.expectRevert(CitizenCheckoutV3.OnlySelf.selector);
        checkout.lockFor(member, 1, block.timestamp);
        vm.stopPrank();
        // Not even the owner of the checkout.
        vm.expectRevert(CitizenCheckoutV3.OnlySelf.selector);
        checkout.lockFor(buyer, mine, block.timestamp);
        assertEq(_held(buyer), mine);
    }

    function testAPauseDoesNotStopACitizenFromMovingTheirMooney() public {
        _mint(buyer, address(0));
        _mint(sponsor, address(0));
        checkout.setPaused(true);
        _openLock(buyer, YEAR);
        vm.prank(buyer);
        checkout.lockHeldMooney();
        vm.warp(block.timestamp + YEAR);
        vm.prank(sponsor);
        checkout.releaseHeldMooney();
        assertEq(mooney.balanceOf(address(checkout)), 0);
    }

    /// @dev Whoever buys, locks and releases in any order, the checkout has
    ///      exactly what it owes, and no MOONEY appears or disappears.
    function testFuzzTheCheckoutAlwaysHoldsWhatItOwes(uint8[24] memory steps) public {
        address[3] memory people = [buyer, sponsor, makeAddr("v3-third")];
        vm.deal(people[2], 100 ether);
        vm.deal(buyer, 100 ether);
        vm.deal(sponsor, 100 ether);
        for (uint256 i = 0; i < steps.length; i++) {
            address who = people[steps[i] % 3];
            uint256 what = (steps[i] / 3) % 5;
            if (what == 0 && nft.balanceOf(who) == 0) {
                _mint(who, address(0));
            } else if (what <= 1 && nft.balanceOf(who) == 1) {
                uint256 id = nft.getOwnedToken(who);
                vm.prank(who);
                checkout.renew{value: PRICE}(id, YEAR, 1, address(0));
            } else if (what == 2 && ve.amounts(who) == 0 && mooney.balanceOf(who) > 0) {
                _openLock(who, YEAR);
            } else if (what == 3) {
                vm.prank(who);
                try checkout.lockHeldMooney() {} catch {}
            } else if (what == 4) {
                vm.warp(block.timestamp + 90 days);
                vm.prank(who);
                try checkout.releaseHeldMooney() {} catch {}
            }
            uint256 owed;
            uint256 everywhere = mooney.balanceOf(address(ve));
            for (uint256 j = 0; j < 3; j++) {
                owed += _held(people[j]);
                everywhere += _mooneyOf(people[j]);
            }
            assertEq(mooney.balanceOf(address(checkout)), owed);
            assertEq(everywhere, pool.ethIn() * 1000);
        }
    }

    function testABrokenVotingContractNeverBlocksAMint() public {
        mooney.mint(buyer, 1 ether);
        _openLock(buyer, YEAR);

        // The lock is open and approved, but the deposit fails.
        vm.mockCallRevert(address(ve), abi.encodeWithSelector(ve.deposit_for.selector), "deposit");
        uint256 id = _mint(buyer, address(0));
        assertEq(_mooneyOf(buyer), BOUGHT);

        // The lock cannot even be read.
        vm.mockCallRevert(address(ve), abi.encodeWithSelector(ve.locked.selector), "locked");
        vm.prank(buyer);
        checkout.renew{value: PRICE}(id, YEAR, 1, address(0));
        assertEq(_mooneyOf(buyer), 2 * BOUGHT);
        assertEq(ve.amounts(buyer), 1 ether);

        // And it can still be taken out after a year.
        vm.warp(block.timestamp + YEAR);
        vm.prank(buyer);
        checkout.releaseHeldMooney();
        assertEq(mooney.balanceOf(buyer), 2 * BOUGHT);
    }

    // ----- Existing citizens -----

    function testExistingCitizenGetsExactlyOneMoreYearAtTheOldPrice() public {
        (uint256 t, uint256 m, uint256 total) = checkout.quote(member, YEAR);
        assertEq(t, OLD_TREASURY);
        assertEq(m, OLD_TOTAL - OLD_TREASURY);
        assertEq(total, OLD_TOTAL);
        assertTrue(checkout.getsOldPrice(0));

        vm.startPrank(member);
        checkout.renew{value: OLD_TOTAL}(0, YEAR, 1, referrer);
        // A renewal by an existing citizen is not a referral.
        _assertSplit(OLD_TREASURY, OLD_TOTAL - OLD_TREASURY, 0);

        assertFalse(checkout.getsOldPrice(0));
        (,, total) = checkout.quote(member, YEAR);
        assertEq(total, PRICE);
        vm.expectRevert(abi.encodeWithSelector(CitizenCheckoutV3.PaymentTooLow.selector, PRICE, OLD_TOTAL));
        checkout.renew{value: OLD_TOTAL}(0, YEAR, 1, address(0));
        checkout.renew{value: PRICE}(0, YEAR, 1, referrer);
        vm.stopPrank();
        _assertSplit(OLD_TREASURY + PRICE - MOONEY_SHARE, OLD_TOTAL - OLD_TREASURY + MOONEY_SHARE, 0);
    }

    function testSeveralYearsGetOneAtTheOldPrice() public {
        (,, uint256 total) = checkout.quote(member, 3 * YEAR);
        assertEq(total, OLD_TOTAL + 2 * PRICE);
        vm.prank(member);
        checkout.renew{value: total}(0, 3 * YEAR, 1, address(0));
        assertFalse(checkout.getsOldPrice(0));
        assertEq(nft.expiresAt(0), block.timestamp + 4 * 365 days);
    }

    function testALapsedCitizenComesBackAtTheOldPrice() public {
        vm.warp(block.timestamp + 900 days);
        vm.prank(member);
        checkout.renew{value: OLD_TOTAL}(0, YEAR, 1, address(0));
        assertEq(nft.expiresAt(0), block.timestamp + 365 days);
    }

    function testTheOldPriceNeverExceedsTheNewOne() public {
        checkout.setAmounts(0.03 ether, 0.001 ether, 0.001 ether); // ETH went up a lot
        (,, uint256 total) = checkout.quote(member, YEAR);
        assertEq(total, 0.03 ether);
        vm.prank(member);
        checkout.renew{value: total}(0, YEAR, 1, address(0));
        // Their old-price year was not used up.
        assertFalse(checkout.usedOldPrice(0));
        checkout.setAmounts(PRICE, MOONEY_SHARE, REFERRAL);
        assertTrue(checkout.getsOldPrice(0));
    }

    function testAnyoneCanPayAndTheOwnerGetsTheMooney() public {
        vm.prank(buyer);
        checkout.renew{value: OLD_TOTAL}(0, YEAR, 1, address(0));
        assertGt(_held(member), 0);
        assertEq(_mooneyOf(buyer), 0);
    }

    function testStablecoinRenewal() public {
        usdc.mint(buyer, 100e6);
        vm.startPrank(buyer);
        usdc.approve(address(checkout), 100e6);
        checkout.renewWithToken(0, YEAR, 1, address(0), address(usdc), 100e6);
        vm.stopPrank();
        _assertSplit(OLD_TREASURY, OLD_TOTAL - OLD_TREASURY, 0);
        assertTrue(checkout.usedOldPrice(0));
    }

    function testOnlyWholeYearsUpToTen() public {
        uint64[4] memory bad = [uint64(0), 30 days, 366 days, 11 * YEAR];
        for (uint256 i = 0; i < bad.length; i++) {
            vm.expectRevert(CitizenCheckoutV3.BadDuration.selector);
            checkout.quote(member, bad[i]);
            vm.prank(member);
            vm.expectRevert(CitizenCheckoutV3.BadDuration.selector);
            checkout.renew{value: 1 ether}(0, bad[i], 1, address(0));
        }
    }

    // ----- Invites and trials -----

    function testFreeTrialThenAPaidYear() public {
        // The server lists the wallet, mints for nothing, and unlists it.
        invites.addToWhitelist(buyer);
        vm.prank(sponsor);
        uint256 id = checkout.mintSponsored(_profile(buyer), 0, 1);
        invites.removeFromWhitelist(buyer);
        _assertSplit(0, 0, 0);

        assertFalse(checkout.getsOldPrice(id));
        (,, uint256 total) = checkout.quote(buyer, YEAR);
        assertEq(total, PRICE);
        vm.startPrank(buyer);
        vm.expectRevert(abi.encodeWithSelector(CitizenCheckoutV3.PaymentTooLow.selector, PRICE, OLD_TOTAL));
        checkout.renew{value: OLD_TOTAL}(id, YEAR, 1, referrer);

        checkout.renew{value: PRICE}(id, YEAR, 1, referrer);
        _assertSplit(PRICE - MOONEY_SHARE - REFERRAL, MOONEY_SHARE, REFERRAL);
        assertEq(checkout.referrerOf(id), referrer);

        // The second payment never pays a referrer.
        checkout.renew{value: PRICE}(id, YEAR, 1, referrer);
        vm.stopPrank();
        assertEq(referrer.balance, REFERRAL);
    }

    function testAReferredMintIsNotPaidForAgainAtRenewal() public {
        uint256 id = _mint(buyer, referrer);
        vm.prank(buyer);
        checkout.renew{value: PRICE}(id, YEAR, 1, referrer);
        assertEq(referrer.balance, REFERRAL);
    }

    function testPartialInviteKeepsItsV2Terms() public {
        uint256 stake = 0.004 ether;
        vm.prank(sponsor);
        uint256 id = checkout.mintSponsored{value: OLD_TREASURY + stake + 1 ether}(_profile(buyer), stake, 1);
        _assertSplit(OLD_TREASURY, stake, 0);
        assertEq(sponsor.balance, 10 ether - OLD_TREASURY - stake);
        assertTrue(checkout.hasPaid(id));
    }

    function testOnlyTheOwnerChangesTheSponsorAndTheOldOneStops() public {
        vm.prank(sponsor);
        vm.expectRevert();
        checkout.setSponsor(buyer);

        checkout.setSponsor(makeAddr("v3-new-sponsor"));
        invites.addToWhitelist(buyer);
        vm.prank(sponsor);
        vm.expectRevert(CitizenCheckoutV3.NotSponsor.selector);
        checkout.mintSponsored(_profile(buyer), 0, 1);

        vm.prank(makeAddr("v3-new-sponsor"));
        checkout.mintSponsored(_profile(buyer), 0, 1);
        assertEq(nft.totalSupply(), 3);
    }

    function testOnlyTheSponsorOrTheOwnerCanSponsor() public {
        vm.prank(buyer);
        vm.expectRevert(CitizenCheckoutV3.NotSponsor.selector);
        checkout.mintSponsored(_profile(buyer), 0, 1);
    }

    function testAListedWalletPaysNothing() public {
        invites.addToWhitelist(buyer);
        vm.prank(buyer);
        uint256 id = checkout.mint{value: 1 ether}(_profile(buyer), 1, referrer);
        vm.prank(buyer);
        checkout.renew{value: 1 ether}(id, YEAR, 1, referrer);
        assertEq(buyer.balance, 10 ether);
        _assertSplit(0, 0, 0);
        assertFalse(checkout.hasPaid(id));
    }

    // ----- Attacks -----

    /// @dev Whatever is bought, every wei paid goes to the treasury, to MOONEY
    ///      or to the referrer, and nobody gets a year for less than its price.
    function testFuzzEveryWeiIsAccountedFor(uint256 price, uint8 yearsBought, uint256 extra, bool existing, bool ref)
        public
    {
        price = bound(price, OLD_TREASURY + MOONEY_SHARE + REFERRAL + 1, 0.5 ether);
        uint256 count = bound(yearsBought, 1, 10);
        extra = bound(extra, 0, 1 ether);
        checkout.setAmounts(price, MOONEY_SHARE, REFERRAL);
        uint256 id = 0;
        address who = member;
        if (!existing) {
            // A free trial: a token that V3 has never been paid for.
            id = nft.give(buyer, 30 days);
            who = buyer;
        }
        bool old = existing && OLD_TOTAL < price;
        uint256 due = old ? OLD_TOTAL + (count - 1) * price : count * price;
        (,, uint256 total) = checkout.quote(who, uint64(count * 365 days));
        assertEq(total, due);

        address payer = makeAddr("v3-payer");
        vm.deal(payer, due + extra);
        vm.prank(payer);
        checkout.renew{value: due + extra}(id, uint64(count * 365 days), 1, ref ? referrer : address(0));
        uint256 reward = ref && !existing ? REFERRAL : 0;
        uint256 toMooney = old ? OLD_TOTAL - OLD_TREASURY + (count - 1) * MOONEY_SHARE : count * MOONEY_SHARE;
        assertEq(payer.balance, extra);
        _assertSplit(due - toMooney - reward, toMooney, reward);
    }

    function testAReferrerCannotReenterOrBlockAMint() public {
        for (uint256 i = 0; i < 2; i++) {
            Reentrant evil = new Reentrant(checkout, 0, i == 1);
            nft.give(address(evil), YEAR);
            uint256 supply = nft.totalSupply();
            address to = makeAddr(i == 0 ? "v3-a" : "v3-b");
            vm.deal(to, PRICE);
            uint256 before = gasleft();
            _mint(to, address(evil));
            assertLt(before - gasleft(), 1_500_000);
            assertEq(evil.reentered(), 0);
            assertEq(nft.totalSupply(), supply + 1);
            assertTrue(checkout.getsOldPrice(0));
            assertEq(address(checkout).balance, 0);
        }
    }

    function testABuyerCannotReenterFromTheRefundToReuseTheOldPrice() public {
        Reentrant evil = new Reentrant(checkout, 0, false);
        vm.deal(address(evil), 1 ether);
        evil.renew(0, OLD_TOTAL * 3);
        assertEq(evil.calls(), 1);
        assertEq(evil.reentered(), 0);
        assertEq(nft.expiresAt(0), block.timestamp + 2 * 365 days);
        assertEq(address(evil).balance, 1 ether - OLD_TOTAL);
        assertTrue(checkout.usedOldPrice(0));
    }

    // ----- The MOONEY pool -----

    function testTheMinimumMooneyIsEnforced() public {
        uint256 bought = MOONEY_SHARE * 1000;
        vm.startPrank(buyer);
        vm.expectRevert(CitizenCheckoutV3.Slippage.selector);
        checkout.mint{value: PRICE}(_profile(buyer), bought + 1);
        vm.expectRevert(CitizenCheckoutV3.Slippage.selector);
        checkout.mint{value: PRICE}(_profile(buyer), 0);
        checkout.mint{value: PRICE}(_profile(buyer), bought);
        vm.stopPrank();
        assertEq(_mooneyOf(buyer), bought);
    }

    /// @dev Also what happens when the FeeHook's owner has taken the liquidity.
    function testAPoolThatRunsOutStopsThePaymentInsteadOfKeepingTheEth() public {
        uint256[2] memory depths = [MOONEY_SHARE - 1, 0];
        for (uint256 i = 0; i < 2; i++) {
            pool.setDepth(depths[i]);
            vm.prank(buyer);
            vm.expectRevert(CitizenCheckoutV3.Slippage.selector);
            checkout.mint{value: PRICE}(_profile(buyer), 1);
        }
        assertEq(buyer.balance, 10 ether);
    }

    function testOnlyThePoolManagerCanCallBack() public {
        vm.deal(address(checkout), 1 ether);
        vm.expectRevert(CitizenCheckoutV3.NotPoolManager.selector);
        checkout.unlockCallback(abi.encode(uint256(1 ether)));
        vm.prank(checkout.owner());
        vm.expectRevert(CitizenCheckoutV3.NotPoolManager.selector);
        checkout.unlockCallback(abi.encode(uint256(1 ether)));
    }

    // ----- Admin -----

    function testItSellsNothingUntilTheFirstAmountsAreSet() public {
        CitizenCheckoutV3 early = new CitizenCheckoutV3(
            address(this), address(nft), address(router), address(weth), address(mooney), address(ve), sponsor, address(pool), feeHook
        );
        assertEq(early.yearPriceWei(), 0);
        vm.expectRevert(CitizenCheckoutV3.NotOpen.selector);
        early.quote(buyer, YEAR);
        vm.prank(buyer);
        vm.expectRevert(CitizenCheckoutV3.NotOpen.selector);
        early.mint{value: 1 ether}(_profile(buyer), 1);

        // Someone who joins between the deployment and the opening is existing.
        nft.give(buyer, YEAR);
        early.setAmounts(PRICE, MOONEY_SHARE, REFERRAL);
        assertEq(early.firstNewTokenId(), 3);
        assertTrue(early.getsOldPrice(2));
    }

    function testAPriceChangeDoesNotMoveTheCutoffOrTheOldPrice() public {
        _mint(buyer, address(0));
        nft.setPricePerSecond(1);
        checkout.setAmounts(0.1 ether, MOONEY_SHARE, REFERRAL);
        assertEq(checkout.firstNewTokenId(), 2);
        (,, uint256 total) = checkout.quote(member, YEAR);
        assertEq(total, OLD_TOTAL);
        (,, total) = checkout.quote(buyer, YEAR);
        assertEq(total, 0.1 ether);
    }

    function testAmountsAreCapped() public {
        vm.startPrank(buyer);
        vm.expectRevert();
        checkout.setAmounts(PRICE, MOONEY_SHARE, REFERRAL);
        vm.stopPrank();

        vm.expectRevert(CitizenCheckoutV3.BadAmounts.selector);
        checkout.setAmounts(0.5 ether + 1, MOONEY_SHARE, REFERRAL);
        vm.expectRevert(CitizenCheckoutV3.BadAmounts.selector);
        checkout.setAmounts(PRICE, 0, REFERRAL);
        // The treasury part of a referred mint must cover the NFT price.
        vm.expectRevert(CitizenCheckoutV3.BadAmounts.selector);
        checkout.setAmounts(OLD_TREASURY + MOONEY_SHARE + REFERRAL, MOONEY_SHARE, REFERRAL);
        checkout.setAmounts(OLD_TREASURY + MOONEY_SHARE + REFERRAL + 1, MOONEY_SHARE, REFERRAL);
        _mint(buyer, referrer);
    }

    function testPauseStopsEverySale() public {
        checkout.setPaused(true);
        vm.startPrank(buyer);
        vm.expectRevert(CitizenCheckoutV3.PausedCheckout.selector);
        checkout.mint{value: PRICE}(_profile(buyer), 1);
        vm.expectRevert(CitizenCheckoutV3.PausedCheckout.selector);
        checkout.mintWithToken(_profile(buyer), 1, address(0), address(usdc), 1);
        vm.expectRevert(CitizenCheckoutV3.PausedCheckout.selector);
        checkout.renew{value: PRICE}(0, YEAR, 1, address(0));
        vm.expectRevert(CitizenCheckoutV3.PausedCheckout.selector);
        checkout.renewWithToken(0, YEAR, 1, address(0), address(usdc), 1);
        vm.stopPrank();
        vm.prank(sponsor);
        vm.expectRevert(CitizenCheckoutV3.PausedCheckout.selector);
        checkout.mintSponsored(_profile(buyer), 0, 1);
    }

    function testUnlistedTokenAndStrayEthAreRejected() public {
        vm.startPrank(buyer);
        vm.expectRevert(abi.encodeWithSelector(CitizenCheckoutV3.TokenNotAccepted.selector, address(mooney)));
        checkout.mintWithToken(_profile(buyer), 1, address(0), address(mooney), 1);
        (bool ok,) = address(checkout).call{value: 1}("");
        vm.stopPrank();
        assertFalse(ok);
    }

    // ----- Mints from other chains -----

    function testTheCrossChainAdapterPaysTheNewPrice() public {
        CrossChainCheckoutAdapter adapter = new CrossChainCheckoutAdapter(address(checkout), address(this));
        adapter.mintTo{value: PRICE + 1}(buyer, "a", "", "", "", "", "", "", "public", "f");
        assertEq(nft.balanceOf(buyer), 1);
        assertEq(buyer.balance, 10 ether + 1);
        _assertSplit(PRICE - MOONEY_SHARE, MOONEY_SHARE, 0);
    }

    // ----- The optional price lock -----

    function _lock() internal {
        nft.setDiscountList(IDiscountList(address(new CheckoutDiscountList(address(invites), address(checkout)))));
        nft.setPricePerSecond(PRICE / 365 days + 1);
    }

    function testWithoutTheLockTheNftContractIsCheaper() public {
        uint256 id = _mint(buyer, address(0));
        vm.prank(buyer);
        nft.renewSubscription{value: OLD_TREASURY}(id, YEAR);
        assertFalse(checkout.usedOldPrice(id));
    }

    function testTheLockClosesTheCheapPathAndChangesNoCheckoutPrice() public {
        _lock();
        vm.startPrank(member);
        vm.expectRevert("InsufficientPayment");
        nft.renewSubscription{value: OLD_TREASURY}(0, YEAR);
        checkout.renew{value: OLD_TOTAL}(0, YEAR, 1, address(0));
        vm.stopPrank();
        _assertSplit(OLD_TREASURY, OLD_TOTAL - OLD_TREASURY, 0);

        _mint(buyer, referrer);
        assertEq(referrer.balance, REFERRAL);

        // Free invites still work through the server's own list.
        address friend = makeAddr("v3-friend");
        invites.addToWhitelist(friend);
        vm.prank(sponsor);
        checkout.mintSponsored(_profile(friend), 0, 1);
        assertEq(nft.balanceOf(friend), 1);

        // Prices can still change afterwards.
        checkout.setAmounts(PRICE * 2, MOONEY_SHARE, REFERRAL);
    }

    function testAReferrerCannotUseTheLockToRenewForFree() public {
        _lock();
        GreedyReferrer greedy = new GreedyReferrer(nft);
        nft.give(address(greedy), YEAR);
        _mint(buyer, address(greedy));
        assertTrue(greedy.tried());
        assertFalse(greedy.renewed());
    }
}
