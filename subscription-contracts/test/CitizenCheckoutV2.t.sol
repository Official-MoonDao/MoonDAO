// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {CitizenCheckoutV2, ISwapRouter, IVotingEscrow} from "../src/CitizenCheckoutV2.sol";
import {CheckoutOnlyMinter} from "../src/CheckoutOnlyMinter.sol";

contract MockERC20 {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        return true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        uint256 allowed = allowance[from][msg.sender];
        if (allowed != type(uint256).max) allowance[from][msg.sender] = allowed - amount;
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        return true;
    }
}

contract MockWETH is MockERC20 {
    function deposit() external payable {
        balanceOf[msg.sender] += msg.value;
    }

    function withdraw(uint256 amount) external {
        balanceOf[msg.sender] -= amount;
        (bool ok,) = msg.sender.call{value: amount}("");
        require(ok, "send");
    }
}

contract MockCitizen {
    uint256 public price;
    address public lastTo;
    uint256 public lastValue;
    address public tokenOwner = address(0xCAFE);
    mapping(address => uint256) public balanceOf;

    function setPrice(uint256 price_) external {
        price = price_;
    }

    function setTokenOwner(address owner_) external {
        tokenOwner = owner_;
    }

    function setCitizenBalance(address who, uint256 count) external {
        balanceOf[who] = count;
    }

    function getRenewalPrice(address, uint64) external view returns (uint256) {
        return price;
    }

    function ownerOf(uint256) external view returns (address) {
        return tokenOwner;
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
        require(msg.value == price, "treasury");
        lastTo = to;
        lastValue = msg.value;
        tokenOwner = to;
        balanceOf[to] += 1;
        return 7;
    }

    function renewSubscription(uint256, uint64) external payable {
        require(msg.value == price, "treasury");
        lastValue = msg.value;
    }
}

contract MockSwapRouter is ISwapRouter {
    MockWETH public weth;
    MockERC20 public mooney;
    uint256 public pulled;

    constructor(MockWETH weth_, MockERC20 mooney_) {
        weth = weth_;
        mooney = mooney_;
    }

    function exactInputSingle(ExactInputSingleParams calldata params) external payable returns (uint256 amountOut) {
        require(params.amountIn > 0, "zero swap");
        require(weth.transferFrom(msg.sender, address(this), params.amountIn), "pull");
        pulled = params.amountIn;
        amountOut = params.amountIn * 1000;
        require(amountOut >= params.amountOutMinimum, "slip");
        mooney.mint(params.recipient, amountOut);
    }

    /// @dev Stable → WETH at a fixed rate: 1 token unit (6 decimals) buys
    ///      1e10 wei, i.e. 1 ETH costs 100_000000 units.
    function exactOutputSingle(ExactOutputSingleParams calldata params) external payable returns (uint256 amountIn) {
        amountIn = (params.amountOut + 1e10 - 1) / 1e10;
        require(amountIn <= params.amountInMaximum, "too much in");
        MockERC20 tokenIn = MockERC20(params.tokenIn);
        require(tokenIn.transferFrom(msg.sender, address(this), amountIn), "pull in");
        weth.mint(params.recipient, params.amountOut);
    }
}

contract MockVe is IVotingEscrow {
    MockERC20 public mooney;
    mapping(address => int128) public amounts;
    mapping(address => uint256) public ends;

    constructor(MockERC20 mooney_) {
        mooney = mooney_;
    }

    function setLock(address who, int128 amount, uint256 end) external {
        amounts[who] = amount;
        ends[who] = end;
    }

    function locked(address addr) external view returns (int128 amount, uint256 end) {
        return (amounts[addr], ends[addr]);
    }

    function deposit_for(address addr, uint256 value) external {
        require(amounts[addr] > 0 && ends[addr] > block.timestamp, "no lock");
        require(mooney.transferFrom(addr, address(this), value), "pull");
        amounts[addr] += int128(uint128(value));
    }
}

contract RejectsEth {
    receive() external payable {
        revert("no");
    }
}

contract CitizenCheckoutV2Test is Test {
    event ReferralReward(address indexed referrer, address indexed citizen, uint256 tokenId, uint256 amount);

    uint256 constant TREASURY = 0.027 ether;

    MockCitizen citizen;
    MockWETH weth;
    MockERC20 mooney;
    MockERC20 usdc;
    MockSwapRouter router;
    MockVe ve;
    CitizenCheckoutV2 checkout;
    CheckoutOnlyMinter allowlist;

    address buyer = address(0xB0B);
    address referrer = address(0xFEE);
    address sponsor = address(0xB206);

    function setUp() public {
        citizen = new MockCitizen();
        citizen.setPrice(TREASURY);
        weth = new MockWETH();
        mooney = new MockERC20();
        router = new MockSwapRouter(weth, mooney);
        ve = new MockVe(mooney);
        checkout = new CitizenCheckoutV2(
            address(this),
            address(citizen),
            address(router),
            address(weth),
            address(mooney),
            address(ve),
            sponsor,
            10000
        );
        allowlist = new CheckoutOnlyMinter(address(checkout));
        citizen.setCitizenBalance(referrer, 1);
        vm.deal(buyer, 10 ether);
        vm.deal(sponsor, 10 ether);
        // CI runs this suite against a fork where fixture addresses like
        // 0xFEE and 0xDEAD already hold ETH, so balances start from zero.
        vm.deal(referrer, 0);

        usdc = new MockERC20();
        checkout.setPaymentToken(address(usdc), 500);
        // The mock WETH pays real ETH on withdraw.
        vm.deal(address(weth), 100 ether);
    }

    /// @dev Mock rate: 1 ETH = 100_000000 token units (see MockSwapRouter).
    function _tokenCost(uint256 weiAmount) internal pure returns (uint256) {
        return (weiAmount + 1e10 - 1) / 1e10;
    }

    function _profile(address to) internal pure returns (CitizenCheckoutV2.Profile memory) {
        return CitizenCheckoutV2.Profile(to, "Ada Lovelace", "bio", "ipfs://img", "Earth", "ada", "ada_l", "https://a.example", "public", "form-99");
    }

    function _total() internal pure returns (uint256) {
        return (TREASURY * 4) / 3;
    }

    // ----- Behavior carried over from V1 -----

    function testQuoteSplitsAQuarterToTheStake() public view {
        (uint256 treasury, uint256 stake, uint256 total) = checkout.quote(buyer, 365 days);
        assertEq(treasury, TREASURY);
        assertEq(total, _total());
        assertEq(stake, total - treasury);
        assertEq(stake * 3, treasury);
    }

    function testUnreferredMintForwardsTreasuryAndSwapsTheQuarter() public {
        uint256 total = _total();
        vm.prank(buyer);
        uint256 tokenId = checkout.mint{value: total}(_profile(buyer), 1);
        assertEq(tokenId, 7);
        assertEq(citizen.lastTo(), buyer);
        assertEq(citizen.lastValue(), TREASURY);
        assertEq(router.pulled(), total - TREASURY);
        assertEq(mooney.balanceOf(buyer), (total - TREASURY) * 1000);
        assertEq(buyer.balance, 10 ether - total);
    }

    function testMintLocksWhenALiveAllowanceExists() public {
        uint256 total = _total();
        uint256 stake = total - TREASURY;
        ve.setLock(buyer, 1, block.timestamp + 365 days);
        vm.prank(buyer);
        mooney.approve(address(ve), type(uint256).max);

        vm.prank(buyer);
        checkout.mint{value: total}(_profile(buyer), 1);

        assertEq(mooney.balanceOf(buyer), 0);
        assertEq(mooney.balanceOf(address(ve)), stake * 1000);
    }

    function testUnderpaymentReverts() public {
        vm.prank(buyer);
        vm.expectRevert();
        checkout.mint{value: TREASURY}(_profile(buyer), 1);
    }

    function testFreeMintRefundsAndDoesNotSwap() public {
        citizen.setPrice(0);
        vm.prank(buyer);
        checkout.mint{value: 0.01 ether}(_profile(buyer), 1, referrer);
        assertEq(citizen.lastValue(), 0);
        assertEq(router.pulled(), 0);
        assertEq(buyer.balance, 10 ether);
        assertEq(referrer.balance, 0);
    }

    function testRenewStakesForTheTokenOwner() public {
        citizen.setTokenOwner(buyer);
        uint256 total = _total();
        address payer = address(0xDAD);
        vm.deal(payer, total);
        vm.prank(payer);
        checkout.renew{value: total}(7, 365 days, 1);
        assertEq(citizen.lastValue(), TREASURY);
        assertEq(mooney.balanceOf(buyer), (total - TREASURY) * 1000);
    }

    function testSponsoredPartialStake() public {
        uint256 userPaid = _total() / 2;
        uint256 stake = userPaid / 4;
        vm.prank(sponsor);
        checkout.mintSponsored{value: TREASURY + stake}(_profile(buyer), stake, 1);
        assertEq(citizen.lastValue(), TREASURY);
        assertEq(router.pulled(), stake);
        assertEq(mooney.balanceOf(buyer), stake * 1000);
    }

    function testStrangerCannotSponsor() public {
        vm.prank(buyer);
        vm.expectRevert(CitizenCheckoutV2.NotSponsor.selector);
        checkout.mintSponsored{value: TREASURY}(_profile(buyer), 0, 1);
    }

    function testAllowlistAcceptsOnlyTheCheckout() public view {
        assertTrue(allowlist.isWhitelisted(address(checkout)));
        assertFalse(allowlist.isWhitelisted(buyer));
    }

    // ----- Referral rewards -----

    function testReferredMintPaysTheReferrerFromTheQuarter() public {
        uint256 total = _total();
        uint256 reward = (total * 100) / 1000;
        uint256 stake = total - TREASURY - reward;

        vm.prank(buyer);
        uint256 tokenId = checkout.mint{value: total}(_profile(buyer), 1, referrer);

        assertEq(tokenId, 7);
        assertEq(citizen.lastValue(), TREASURY); // treasury share untouched
        assertEq(referrer.balance, reward);
        assertEq(checkout.referralEarnings(referrer), reward);
        assertEq(router.pulled(), stake);
        assertEq(mooney.balanceOf(buyer), stake * 1000);
        assertEq(buyer.balance, 10 ether - total); // wallet price unchanged
    }

    function testReferredMintEmitsTheRewardEvent() public {
        uint256 reward = (_total() * 100) / 1000;
        vm.expectEmit(true, true, false, true);
        emit ReferralReward(referrer, buyer, 7, reward);
        vm.prank(buyer);
        checkout.mint{value: _total()}(_profile(buyer), 1, referrer);
    }

    function testNonCitizenReferrerEarnsNothing() public {
        address stranger = address(0xDEAD);
        vm.deal(stranger, 0);
        vm.prank(buyer);
        checkout.mint{value: _total()}(_profile(buyer), 1, stranger);
        assertEq(stranger.balance, 0);
        assertEq(router.pulled(), _total() - TREASURY);
    }

    function testSelfReferralEarnsNothing() public {
        citizen.setCitizenBalance(buyer, 1);
        vm.prank(buyer);
        checkout.mint{value: _total()}(_profile(buyer), 1, buyer);
        assertEq(checkout.referralEarnings(buyer), 0);
        assertEq(router.pulled(), _total() - TREASURY);
    }

    function testZeroReferrerMatchesUnreferredMint() public {
        vm.prank(buyer);
        checkout.mint{value: _total()}(_profile(buyer), 1, address(0));
        assertEq(router.pulled(), _total() - TREASURY);
    }

    function testRewardFallsBackToTheStakeWhenTheReferrerRejectsEth() public {
        RejectsEth rejector = new RejectsEth();
        citizen.setCitizenBalance(address(rejector), 1);
        vm.prank(buyer);
        checkout.mint{value: _total()}(_profile(buyer), 1, address(rejector));
        assertEq(address(rejector).balance, 0);
        assertEq(checkout.referralEarnings(address(rejector)), 0);
        assertEq(router.pulled(), _total() - TREASURY);
    }

    function testReferralEarningsAccumulateAcrossMints() public {
        uint256 reward = (_total() * 100) / 1000;
        address second = address(0xB0B2);
        vm.deal(second, 1 ether);

        vm.prank(buyer);
        checkout.mint{value: _total()}(_profile(buyer), 1, referrer);
        vm.prank(second);
        checkout.mint{value: _total()}(_profile(second), 1, referrer);

        assertEq(checkout.referralEarnings(referrer), reward * 2);
        assertEq(referrer.balance, reward * 2);
    }

    function testMaxReferralBpsLeavesTreasuryWhole() public {
        checkout.setReferralBps(250);
        uint256 total = _total();
        uint256 reward = (total * 250) / 1000;

        vm.prank(buyer);
        checkout.mint{value: total}(_profile(buyer), 1, referrer);

        assertEq(citizen.lastValue(), TREASURY);
        assertEq(referrer.balance, reward);
        // The quarter is exactly consumed by the reward, so no swap runs.
        assertEq(router.pulled(), total - TREASURY - reward);
    }

    function testSetReferralBpsIsCappedAndOwnerOnly() public {
        vm.expectRevert(CitizenCheckoutV2.ReferralBpsTooHigh.selector);
        checkout.setReferralBps(251);

        vm.prank(buyer);
        vm.expectRevert();
        checkout.setReferralBps(50);

        checkout.setReferralBps(0);
        vm.prank(buyer);
        checkout.mint{value: _total()}(_profile(buyer), 1, referrer);
        assertEq(referrer.balance, 0);
        assertEq(router.pulled(), _total() - TREASURY);
    }

    // ----- Stablecoin payments -----

    function testMintWithTokenPaysTreasuryAndStakesLikeEth() public {
        uint256 total = _total();
        uint256 needed = _tokenCost(total);
        usdc.mint(buyer, needed + 5_000000);
        vm.startPrank(buyer);
        usdc.approve(address(checkout), needed + 5_000000);
        uint256 tokenId = checkout.mintWithToken(_profile(buyer), 1, address(0), address(usdc), needed + 5_000000);
        vm.stopPrank();

        assertEq(tokenId, 7);
        assertEq(citizen.lastValue(), TREASURY);
        assertEq(router.pulled(), total - TREASURY);
        assertEq(mooney.balanceOf(buyer), (total - TREASURY) * 1000);
        // Unswapped stable refunded, nothing stranded on the checkout.
        assertEq(usdc.balanceOf(buyer), 5_000000);
        assertEq(usdc.balanceOf(address(checkout)), 0);
        assertEq(address(checkout).balance, 0);
        assertEq(buyer.balance, 10 ether); // no ETH spent
    }

    function testMintWithTokenPaysTheReferrerInEth() public {
        uint256 total = _total();
        uint256 reward = (total * 100) / 1000;
        uint256 needed = _tokenCost(total);
        usdc.mint(buyer, needed);
        vm.startPrank(buyer);
        usdc.approve(address(checkout), needed);
        checkout.mintWithToken(_profile(buyer), 1, referrer, address(usdc), needed);
        vm.stopPrank();

        assertEq(citizen.lastValue(), TREASURY);
        assertEq(referrer.balance, reward);
        assertEq(checkout.referralEarnings(referrer), reward);
        assertEq(router.pulled(), total - TREASURY - reward);
    }

    function testMintWithUnlistedTokenReverts() public {
        MockERC20 other = new MockERC20();
        other.mint(buyer, 100_000000);
        vm.startPrank(buyer);
        other.approve(address(checkout), 100_000000);
        vm.expectRevert(abi.encodeWithSelector(CitizenCheckoutV2.TokenNotAccepted.selector, address(other)));
        checkout.mintWithToken(_profile(buyer), 1, address(0), address(other), 100_000000);
        vm.stopPrank();
    }

    function testMintWithTokenTooSmallMaxReverts() public {
        uint256 needed = _tokenCost(_total());
        usdc.mint(buyer, needed - 1);
        vm.startPrank(buyer);
        usdc.approve(address(checkout), needed - 1);
        vm.expectRevert();
        checkout.mintWithToken(_profile(buyer), 1, address(0), address(usdc), needed - 1);
        vm.stopPrank();
    }

    function testFreeMintWithTokenPullsNothing() public {
        citizen.setPrice(0);
        usdc.mint(buyer, 100_000000);
        vm.prank(buyer);
        uint256 tokenId = checkout.mintWithToken(_profile(buyer), 1, referrer, address(usdc), 100_000000);
        assertEq(tokenId, 7);
        assertEq(usdc.balanceOf(buyer), 100_000000);
        assertEq(router.pulled(), 0);
    }

    function testRenewWithTokenStakesForTheTokenOwner() public {
        citizen.setTokenOwner(buyer);
        uint256 total = _total();
        uint256 needed = _tokenCost(total);
        address payer = address(0xDAD);
        vm.deal(payer, 0);
        usdc.mint(payer, needed);
        vm.startPrank(payer);
        usdc.approve(address(checkout), needed);
        checkout.renewWithToken(7, 365 days, 1, address(usdc), needed);
        vm.stopPrank();

        assertEq(citizen.lastValue(), TREASURY);
        assertEq(mooney.balanceOf(buyer), (total - TREASURY) * 1000);
        assertEq(usdc.balanceOf(payer), 0);
        assertEq(address(checkout).balance, 0);
    }

    function testSetPaymentTokenIsOwnerOnly() public {
        vm.prank(buyer);
        vm.expectRevert();
        checkout.setPaymentToken(address(usdc), 500);

        checkout.setPaymentToken(address(usdc), 0); // delist
        usdc.mint(buyer, 100_000000);
        vm.startPrank(buyer);
        usdc.approve(address(checkout), 100_000000);
        vm.expectRevert(abi.encodeWithSelector(CitizenCheckoutV2.TokenNotAccepted.selector, address(usdc)));
        checkout.mintWithToken(_profile(buyer), 1, address(0), address(usdc), 100_000000);
        vm.stopPrank();
    }

    function testStrayEthIsRejected() public {
        vm.prank(buyer);
        (bool ok,) = address(checkout).call{value: 1 ether}("");
        assertFalse(ok);
    }

    function testReferralRewardForQuote() public view {
        uint256 total = _total();
        assertEq(checkout.referralRewardFor(referrer, buyer, total), (total * 100) / 1000);
        assertEq(checkout.referralRewardFor(address(0), buyer, total), 0);
        assertEq(checkout.referralRewardFor(buyer, buyer, total), 0);
        assertEq(checkout.referralRewardFor(address(0xDEAD), buyer, total), 0);
    }
}
