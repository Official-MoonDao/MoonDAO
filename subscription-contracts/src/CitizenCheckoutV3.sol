// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IPoolManager} from "v4-core/src/interfaces/IPoolManager.sol";
import {IUnlockCallback} from "v4-core/src/interfaces/callback/IUnlockCallback.sol";
import {IHooks} from "v4-core/src/interfaces/IHooks.sol";
import {TickMath} from "v4-core/src/libraries/TickMath.sol";
import {BalanceDelta} from "v4-core/src/types/BalanceDelta.sol";
import {Currency} from "v4-core/src/types/Currency.sol";
import {PoolKey} from "v4-core/src/types/PoolKey.sol";
import {SwapParams} from "v4-core/src/types/PoolOperation.sol";

interface IMoonDAOCitizen {
    function getRenewalPrice(address owner, uint64 duration) external view returns (uint256);

    function ownerOf(uint256 tokenId) external view returns (address);

    function balanceOf(address owner) external view returns (uint256);

    function getOwnedToken(address owner) external view returns (uint256);

    function totalSupply() external view returns (uint256);

    function mintTo(
        address to,
        string calldata name,
        string calldata bio,
        string calldata image,
        string calldata location,
        string calldata discord,
        string calldata twitter,
        string calldata website,
        string calldata _view,
        string calldata formId
    ) external payable returns (uint256);

    function renewSubscription(uint256 tokenId, uint64 duration) external payable;
}

interface IWETH9 {
    function withdraw(uint256 amount) external;
}

interface ISwapRouter {
    struct ExactOutputSingleParams {
        address tokenIn;
        address tokenOut;
        uint24 fee;
        address recipient;
        uint256 amountOut;
        uint256 amountInMaximum;
        uint160 sqrtPriceLimitX96;
    }

    function exactOutputSingle(ExactOutputSingleParams calldata params) external payable returns (uint256 amountIn);
}

interface IVotingEscrow {
    function locked(address addr) external view returns (int128 amount, uint256 end);

    function deposit_for(address addr, uint256 value) external;
}

/// @title CitizenCheckoutV3
/// @notice Sells citizenship at a price this contract sets, instead of a
///         multiple of the price on MoonDAOCitizen. From every paid year:
///
///         - `mooneyWei` buys MOONEY for the citizen, always in full, and
///           locks it as their vMOONEY (see `held`);
///         - `referralWei` goes to a valid referrer, once per new paying
///           citizen;
///         - everything else goes through MoonDAOCitizen to the treasury.
///
///         Citizens who existed when the first price was set (`setAmounts`)
///         get one more year at the old price and the old split, whenever they
///         use it. Everyone else pays the new price, including people on a
///         free trial that started after that.
///
///         MoonDAOCitizen is immutable and has its own lower price. Anyone can
///         call its `renewSubscription` directly, pay that price, and get no
///         MOONEY. CheckoutDiscountList explains how the Admin Safe can close
///         that door; `settling` is the hook it needs.
///
///         Payment is ETH, or any owner-listed stablecoin: a stable payment
///         is swapped for exactly the ETH total up front (leftovers refunded
///         to the payer) and then settles identically to an ETH payment.
///
///         The MOONEY comes from the ETH/MOONEY pool that the FeeHook earns its
///         fees from, so part of each purchase goes to vMOONEY holders. Nobody
///         can buy here once the FeeHook's liquidity is taken out of that pool.
contract CitizenCheckoutV3 is Ownable, ReentrancyGuard, IUnlockCallback {
    using SafeERC20 for IERC20;

    uint64 public constant ONE_YEAR = 365 days;

    /// @notice Ceiling for the yearly price, so a typo cannot overcharge.
    uint256 public constant MAX_YEAR_PRICE = 0.5 ether;

    uint256 public constant MAX_YEARS = 10;

    /// @notice Enough for a smart-account wallet. Keeps a hostile referrer
    ///         from burning the gas of someone else's mint.
    uint256 public constant REFERRAL_GAS = 100_000;

    /// @notice The fee and tick spacing of the FeeHook's ETH/MOONEY pool.
    uint24 public constant MOONEY_POOL_FEE = 10_000;
    int24 public constant MOONEY_POOL_TICK_SPACING = 200;

    IMoonDAOCitizen public immutable citizen;
    /// @notice Swaps stablecoin payments into ETH. MOONEY is not bought here.
    ISwapRouter public immutable swapRouter;
    IWETH9 public immutable weth;
    IERC20 public immutable mooney;
    IVotingEscrow public immutable ve;
    IPoolManager public immutable poolManager;
    IHooks public immutable feeHook;

    /// @notice May call `mintSponsored` (the gas-sponsor key for free and partial invites).
    address public sponsor;

    bool public paused;

    /// @notice True only while this contract is inside a MoonDAOCitizen call
    ///         that it has been paid for. Read by CheckoutDiscountList.
    bool public settling;

    /// @notice What a wallet pays for one year. Zero until the Admin Safe opens
    ///         this checkout, so a nonzero value means it is live.
    uint256 public yearPriceWei;

    /// @notice Part of `yearPriceWei` that buys MOONEY for the citizen.
    uint256 public mooneyWei;

    /// @notice Part of `yearPriceWei` paid to a valid referrer.
    uint256 public referralWei;

    /// @notice Token ids below this existed when the first price was set.
    uint256 public firstNewTokenId;

    /// @notice The old yearly price: treasury share and MOONEY share.
    uint256 public oldTreasuryWei;
    uint256 public oldMooneyWei;

    /// @notice True once a token has had its one more year at the old price.
    mapping(uint256 => bool) public usedOldPrice;

    /// @notice True once someone has paid for this token through this contract.
    ///         A referral is paid only on a new citizen's first payment.
    mapping(uint256 => bool) public hasPaid;

    /// @notice Who was paid for bringing in this citizen, zero if nobody.
    mapping(uint256 => address) public referrerOf;

    /// @notice Cumulative ETH paid to each referrer, for display.
    mapping(address => uint256) public referralEarnings;

    /// @notice Fee tier of the token/WETH pool a payment token is swapped
    ///         through. Zero means the token is not accepted.
    mapping(address => uint24) public paymentTokenPoolFee;

    /// @notice Sent to a wallet with no MOONEY, so that it can open a lock.
    uint256 public constant SEED = 1 ether;

    struct Held {
        uint192 amount;
        uint64 releaseAt;
    }

    /// @notice MOONEY that belongs to a citizen and waits for their vMOONEY
    ///         lock. Only that citizen can move it: into a lock at any time, or
    ///         out unlocked from `releaseAt`. The owner cannot, and a pause does
    ///         not stop it.
    mapping(address => Held) public held;

    struct Profile {
        address to;
        string name;
        string bio;
        string image;
        string location;
        string discord;
        string twitter;
        string website;
        string viewData;
        string formId;
    }

    /// @dev `locked` is always true here. The older checkouts also emit it for
    ///      MOONEY that they sent out unlocked.
    event Stake(address indexed citizen, uint256 mooneyAmount, bool locked);
    /// @dev `total` is everything now held for them, after the seed.
    event MooneyHeld(address indexed citizen, uint256 bought, uint256 total, uint256 releaseAt);
    event MooneyReleased(address indexed citizen, uint256 amount);
    event ReferralReward(address indexed referrer, address indexed citizen, uint256 tokenId, uint256 amount);
    event AmountsUpdated(uint256 yearPriceWei, uint256 mooneyWei, uint256 referralWei);
    event OldPriceUsed(uint256 indexed tokenId);
    event SponsorUpdated(address sponsor);
    event Paused(bool paused);
    event PaymentTokenUpdated(address indexed token, uint24 poolFee);
    event TokenPayment(address indexed payer, address indexed token, uint256 amountIn, uint256 ethOut);

    error PausedCheckout();
    error PaymentTooLow(uint256 required, uint256 sent);
    error NotSponsor();
    error Slippage();
    error NotOpen();
    error BadAmounts();
    error BadDuration();
    error TokenNotAccepted(address token);
    error UnexpectedEth();
    error NotPoolManager();
    error NothingHeld();
    error StillHeld(uint256 releaseAt);
    error LockTooShort(uint256 end, uint256 needed);
    error OnlySelf();

    constructor(
        address owner_,
        address citizen_,
        address swapRouter_,
        address weth_,
        address mooney_,
        address ve_,
        address sponsor_,
        address poolManager_,
        address feeHook_
    ) Ownable(owner_) {
        require(owner_ != address(0) && citizen_ != address(0), "address");
        require(swapRouter_ != address(0) && weth_ != address(0), "address");
        require(mooney_ != address(0) && ve_ != address(0), "address");
        require(poolManager_ != address(0) && feeHook_ != address(0), "address");
        citizen = IMoonDAOCitizen(citizen_);
        swapRouter = ISwapRouter(swapRouter_);
        weth = IWETH9(weth_);
        mooney = IERC20(mooney_);
        ve = IVotingEscrow(ve_);
        sponsor = sponsor_;
        poolManager = IPoolManager(poolManager_);
        feeHook = IHooks(feeHook_);
    }

    /// @notice Treasury share, MOONEY share, and wallet total for `who` over
    ///         `duration`, which must be whole years. For a wallet that holds a
    ///         citizen NFT this is the price of renewing it, otherwise the price
    ///         of minting. A referral moves `referralWei` out of the treasury
    ///         share and never changes the other two.
    function quote(address who, uint64 duration) public view returns (uint256 treasury, uint256 stake, uint256 total) {
        bool old = citizen.balanceOf(who) > 0 && getsOldPrice(citizen.getOwnedToken(who));
        (treasury, stake) = _price(who, duration, old);
        total = treasury + stake;
    }

    /// @notice Whether the next year of this citizenship is sold at the old
    ///         price. Never true when the old price is the higher one.
    function getsOldPrice(uint256 tokenId) public view returns (bool) {
        return tokenId < firstNewTokenId && !usedOldPrice[tokenId] && oldTreasuryWei + oldMooneyWei < yearPriceWei;
    }

    /// @dev A wallet on the MoonDAOCitizen discount list (free invites) pays
    ///      nothing. With `old`, one of the years is at the old price.
    function _price(address who, uint64 duration, bool old) internal view returns (uint256 treasury, uint256 stake) {
        uint256 count = duration / ONE_YEAR;
        if (count == 0 || count > MAX_YEARS || duration % ONE_YEAR != 0) revert BadDuration();
        if (yearPriceWei == 0) revert NotOpen();
        if (citizen.getRenewalPrice(who, duration) == 0) return (0, 0);
        if (old) {
            treasury = oldTreasuryWei;
            stake = oldMooneyWei;
            count -= 1;
        }
        treasury += (yearPriceWei - mooneyWei) * count;
        stake += mooneyWei * count;
    }

    /// @notice Reward for bringing in `to`, zero when the referrer does not
    ///         qualify. A referrer must hold a citizen NFT and cannot be the new
    ///         citizen. They also earn nothing when they make the payment.
    function referralRewardFor(address referrer, address to) public view returns (uint256) {
        if (referrer == address(0) || referrer == to) return 0;
        if (citizen.balanceOf(referrer) == 0) return 0;
        return referralWei;
    }

    function mint(Profile calldata profile, uint256 minMooneyOut) external payable nonReentrant returns (uint256 tokenId) {
        return _mintWithEth(profile, minMooneyOut, address(0));
    }

    /// @notice Mint with a referral. An invalid referrer earns nothing and the
    ///         mint proceeds exactly like an unreferred one, so a stale link
    ///         never blocks a signup. ETH above the price is refunded.
    function mint(Profile calldata profile, uint256 minMooneyOut, address referrer)
        external
        payable
        nonReentrant
        returns (uint256 tokenId)
    {
        return _mintWithEth(profile, minMooneyOut, referrer);
    }

    /// @notice Mint paid in an owner-listed stablecoin instead of ETH. Pulls
    ///         up to `maxTokenIn` of `token` from the caller, swaps it for
    ///         exactly the ETH total and refunds the remainder. The referral
    ///         is still paid in ETH.
    function mintWithToken(
        Profile calldata profile,
        uint256 minMooneyOut,
        address referrer,
        address token,
        uint256 maxTokenIn
    ) external nonReentrant returns (uint256 tokenId) {
        if (paused) revert PausedCheckout();
        (uint256 treasury, uint256 stake) = _price(profile.to, ONE_YEAR, false);
        if (treasury == 0) return _mint(profile, 0);
        _payInToken(token, maxTokenIn, treasury + stake);
        return _settleMint(profile, minMooneyOut, referrer, treasury, stake);
    }

    function _mintWithEth(Profile calldata profile, uint256 minMooneyOut, address referrer)
        internal
        returns (uint256 tokenId)
    {
        if (paused) revert PausedCheckout();
        (uint256 treasury, uint256 stake) = _price(profile.to, ONE_YEAR, false);
        _takeEth(treasury + stake);
        if (treasury == 0) return _mint(profile, 0);
        return _settleMint(profile, minMooneyOut, referrer, treasury, stake);
    }

    /// @dev Settles a fully funded mint. The ETH is already in this contract.
    function _settleMint(
        Profile calldata profile,
        uint256 minMooneyOut,
        address referrer,
        uint256 treasury,
        uint256 stake
    ) internal returns (uint256 tokenId) {
        uint256 reward = msg.sender == referrer ? 0 : referralRewardFor(referrer, profile.to);
        settling = true;
        tokenId = _mint(profile, treasury - reward);
        settling = false;
        hasPaid[tokenId] = true;
        if (reward > 0) stake += _payReferrer(referrer, profile.to, tokenId, reward);
        _buyAndDeliver(profile.to, stake, minMooneyOut);
    }

    /// @notice Renew for whole years. Anyone may pay; the MOONEY always goes to
    ///         the token owner. `referrer` counts only on the first payment of a
    ///         citizen who joined after the first price was set, which is how a
    ///         free trial becomes a paid citizenship. Pass zero otherwise.
    ///         ETH above the price is refunded.
    function renew(uint256 tokenId, uint64 duration, uint256 minMooneyOut, address referrer)
        external
        payable
        nonReentrant
    {
        if (paused) revert PausedCheckout();
        address owner = citizen.ownerOf(tokenId);
        bool old = getsOldPrice(tokenId);
        (uint256 treasury, uint256 stake) = _price(owner, duration, old);
        _takeEth(treasury + stake);
        _settleRenewal(tokenId, duration, minMooneyOut, referrer, owner, treasury, stake, old);
    }

    /// @notice `renew`, paid in an owner-listed stablecoin.
    function renewWithToken(
        uint256 tokenId,
        uint64 duration,
        uint256 minMooneyOut,
        address referrer,
        address token,
        uint256 maxTokenIn
    ) external nonReentrant {
        if (paused) revert PausedCheckout();
        address owner = citizen.ownerOf(tokenId);
        bool old = getsOldPrice(tokenId);
        (uint256 treasury, uint256 stake) = _price(owner, duration, old);
        if (treasury > 0) _payInToken(token, maxTokenIn, treasury + stake);
        _settleRenewal(tokenId, duration, minMooneyOut, referrer, owner, treasury, stake, old);
    }

    /// @dev Settles a fully funded renewal. The ETH is already in this contract.
    function _settleRenewal(
        uint256 tokenId,
        uint64 duration,
        uint256 minMooneyOut,
        address referrer,
        address owner,
        uint256 treasury,
        uint256 stake,
        bool old
    ) internal {
        if (treasury == 0) {
            citizen.renewSubscription(tokenId, duration);
            return;
        }
        uint256 reward;
        if (tokenId >= firstNewTokenId && !hasPaid[tokenId] && msg.sender != referrer) {
            reward = referralRewardFor(referrer, owner);
        }
        hasPaid[tokenId] = true;
        if (old) {
            usedOldPrice[tokenId] = true;
            emit OldPriceUsed(tokenId);
        }
        settling = true;
        citizen.renewSubscription{value: treasury - reward}(tokenId, duration);
        settling = false;
        if (reward > 0) stake += _payReferrer(referrer, owner, tokenId, reward);
        _buyAndDeliver(owner, stake, minMooneyOut);
    }

    /// @dev Returns what could not be paid. A referrer that cannot receive ETH
    ///      forfeits the reward to the citizen's MOONEY instead of blocking
    ///      the payment.
    function _payReferrer(address referrer, address to, uint256 tokenId, uint256 reward)
        internal
        returns (uint256 unpaid)
    {
        (bool ok,) = referrer.call{value: reward, gas: REFERRAL_GAS}("");
        if (!ok) return reward;
        referrerOf[tokenId] = referrer;
        referralEarnings[referrer] += reward;
        emit ReferralReward(referrer, to, tokenId, reward);
    }

    /// @dev Keeps `total` of the ETH sent and returns the rest.
    function _takeEth(uint256 total) internal {
        if (msg.value < total) revert PaymentTooLow(total, msg.value);
        _refund(msg.sender, msg.value - total);
    }

    /// @dev Pulls up to `maxTokenIn` of `token` from the caller and turns it
    ///      into exactly `ethOut` wei held by this contract, refunding the
    ///      remainder. Reverts if the token is not listed or `maxTokenIn`
    ///      does not cover the swap.
    function _payInToken(address token, uint256 maxTokenIn, uint256 ethOut) internal {
        uint24 fee = paymentTokenPoolFee[token];
        if (fee == 0) revert TokenNotAccepted(token);
        IERC20(token).safeTransferFrom(msg.sender, address(this), maxTokenIn);
        IERC20(token).forceApprove(address(swapRouter), maxTokenIn);
        uint256 amountIn = swapRouter.exactOutputSingle(
            ISwapRouter.ExactOutputSingleParams({
                tokenIn: token,
                tokenOut: address(weth),
                fee: fee,
                recipient: address(this),
                amountOut: ethOut,
                amountInMaximum: maxTokenIn,
                sqrtPriceLimitX96: 0
            })
        );
        IERC20(token).forceApprove(address(swapRouter), 0);
        if (maxTokenIn > amountIn) {
            IERC20(token).safeTransfer(msg.sender, maxTokenIn - amountIn);
        }
        weth.withdraw(ethOut);
        emit TokenPayment(msg.sender, token, amountIn, ethOut);
    }

    /// @notice Sponsor path for free and partial invites, unchanged from V2:
    ///         the sponsor pays the MoonDAOCitizen price for that wallet (zero
    ///         when it is on the discount list). `stakeWei` is the amount of
    ///         this payment that buys MOONEY. The rest of `msg.value` is
    ///         refunded to the sponsor. A free invite passes `stakeWei = 0`.
    function mintSponsored(Profile calldata profile, uint256 stakeWei, uint256 minMooneyOut)
        external
        payable
        nonReentrant
        returns (uint256 tokenId)
    {
        if (paused) revert PausedCheckout();
        if (msg.sender != sponsor && msg.sender != owner()) revert NotSponsor();
        uint256 treasury = citizen.getRenewalPrice(profile.to, ONE_YEAR);
        if (msg.value < treasury + stakeWei) revert PaymentTooLow(treasury + stakeWei, msg.value);
        tokenId = _mint(profile, treasury);
        if (stakeWei > 0) {
            // Only a partial invite, which the citizen paid for, buys MOONEY.
            hasPaid[tokenId] = true;
            _buyAndDeliver(profile.to, stakeWei, minMooneyOut);
        }
        _refund(msg.sender, msg.value - treasury - stakeWei);
    }

    /// @dev `mintTo` takes ten arguments. Encoding that call in one function
    ///      overruns the stack under the coverage compiler, so the profile is
    ///      encoded in two halves and stitched.
    function _mint(Profile calldata profile, uint256 treasury) internal returns (uint256 tokenId) {
        bytes memory head = _encodeHead(profile.to, profile.name, profile.bio, profile.image, profile.location);
        bytes memory tail = _encodeTail(
            profile.discord, profile.twitter, profile.website, profile.viewData, profile.formId
        );
        bytes memory args = _joinProfile(head, tail);
        address citizenAddr = address(citizen);
        bytes4 selector = IMoonDAOCitizen.mintTo.selector;
        assembly {
            let data := add(args, 32)
            let len := mload(args)
            let dest := mload(0x40)
            mstore(dest, selector)
            let src := data
            let end := add(src, len)
            for {} lt(src, end) {} {
                mstore(add(dest, add(4, sub(src, data))), mload(src))
                src := add(src, 32)
            }
            let total := add(len, 4)
            let ok := call(gas(), citizenAddr, treasury, dest, total, 0, 32)
            if iszero(ok) {
                returndatacopy(0, 0, returndatasize())
                revert(0, returndatasize())
            }
            tokenId := mload(0)
        }
    }

    function _encodeHead(
        address to,
        string calldata name,
        string calldata bio,
        string calldata image,
        string calldata location
    ) internal pure returns (bytes memory) {
        return abi.encode(to, name, bio, image, location);
    }

    function _encodeTail(
        string calldata discord,
        string calldata twitter,
        string calldata website,
        string calldata viewData,
        string calldata formId
    ) internal pure returns (bytes memory) {
        return abi.encode(discord, twitter, website, viewData, formId);
    }

    /// @dev Stitch two 5-word ABI blobs into the 10-word mintTo argument block.
    function _joinProfile(bytes memory head, bytes memory tail) internal pure returns (bytes memory) {
        uint256 headBodies = head.length - 160;
        uint256 tailBodies = tail.length - 160;
        bytes memory out = new bytes(320 + headBodies + tailBodies);
        // address
        assembly {
            mstore(add(out, 32), mload(add(head, 32)))
        }
        // First four strings lived at head offsets; shift them by +160 so they
        // sit after a 10-word head instead of a 5-word head.
        for (uint256 i = 0; i < 4; i++) {
            uint256 oldOff;
            assembly {
                oldOff := mload(add(head, add(64, mul(i, 32))))
            }
            uint256 newOff = oldOff + 160;
            assembly {
                mstore(add(out, add(64, mul(i, 32))), newOff)
            }
        }
        for (uint256 i = 0; i < 5; i++) {
            uint256 oldOff;
            assembly {
                oldOff := mload(add(tail, add(32, mul(i, 32))))
            }
            uint256 newOff = 160 + headBodies + oldOff;
            assembly {
                mstore(add(out, add(192, mul(i, 32))), newOff)
            }
        }
        // Copy bodies. Head bodies start at byte 160 of `head`.
        assembly {
            let dest := add(out, 352) // 32 length prefix + 320 head
            let hlen := sub(mload(head), 160)
            let src := add(head, 192) // 32 length prefix + 160
            for { let i := 0 } lt(i, hlen) { i := add(i, 32) } {
                mstore(add(dest, i), mload(add(src, i)))
            }
            dest := add(dest, hlen)
            let tlen := sub(mload(tail), 160)
            src := add(tail, 192)
            for { let i := 0 } lt(i, tlen) { i := add(i, 32) } {
                mstore(add(dest, i), mload(add(src, i)))
            }
        }
        return out;
    }

    function setSponsor(address sponsor_) external onlyOwner {
        sponsor = sponsor_;
        emit SponsorUpdated(sponsor_);
    }

    function setPaused(bool paused_) external onlyOwner {
        paused = paused_;
        emit Paused(paused_);
    }

    /// @notice Set what a year costs and how it is split. The first call opens
    ///         the checkout: it records every existing citizen and the price
    ///         they pay today, for their one more year.
    ///
    ///         What is left for the treasury after MOONEY and a referral must
    ///         cover the price on MoonDAOCitizen, or referred mints would
    ///         revert. If this call reverts for that reason, lower
    ///         `MoonDAOCitizen.pricePerSecond` first.
    function setAmounts(uint256 yearPriceWei_, uint256 mooneyWei_, uint256 referralWei_) external onlyOwner {
        if (yearPriceWei_ > MAX_YEAR_PRICE || mooneyWei_ == 0) revert BadAmounts();
        if (yearPriceWei == 0) {
            firstNewTokenId = citizen.totalSupply();
            oldTreasuryWei = citizen.getRenewalPrice(address(this), ONE_YEAR);
            oldMooneyWei = (oldTreasuryWei * 4) / 3 - oldTreasuryWei;
        }
        settling = true;
        uint256 floor = citizen.getRenewalPrice(address(this), ONE_YEAR);
        settling = false;
        if (yearPriceWei_ <= mooneyWei_ + referralWei_ + floor) revert BadAmounts();
        yearPriceWei = yearPriceWei_;
        mooneyWei = mooneyWei_;
        referralWei = referralWei_;
        emit AmountsUpdated(yearPriceWei_, mooneyWei_, referralWei_);
    }

    /// @notice List a payment token with the fee tier of its WETH pool, or
    ///         delist it with `poolFee = 0`.
    function setPaymentToken(address token, uint24 poolFee_) external onlyOwner {
        require(token != address(0), "address");
        paymentTokenPoolFee[token] = poolFee_;
        emit PaymentTokenUpdated(token, poolFee_);
    }

    /// @dev Accepts the ETH that WETH sends back in `_payInToken`.
    receive() external payable {
        if (msg.sender != address(weth)) revert UnexpectedEth();
    }

    function _refund(address to, uint256 amount) internal {
        if (amount == 0) return;
        (bool ok,) = to.call{value: amount}("");
        require(ok, "refund");
    }

    function _buyAndDeliver(address to, uint256 stakeWei, uint256 minMooneyOut) internal {
        if (minMooneyOut == 0) revert Slippage();
        uint256 bought = abi.decode(poolManager.unlock(abi.encode(stakeWei)), (uint256));
        if (bought < minMooneyOut) revert Slippage();
        _lockOrHold(to, bought);
    }

    /// @notice Only for Uniswap's pool manager, which calls it while
    ///         `_buyAndDeliver` waits: swaps that ETH for MOONEY.
    function unlockCallback(bytes calldata data) external returns (bytes memory) {
        if (msg.sender != address(poolManager)) revert NotPoolManager();
        uint256 stakeWei = abi.decode(data, (uint256));
        // ETH is the zero address, so it is always currency0.
        PoolKey memory key = PoolKey({
            currency0: Currency.wrap(address(0)),
            currency1: Currency.wrap(address(mooney)),
            fee: MOONEY_POOL_FEE,
            tickSpacing: MOONEY_POOL_TICK_SPACING,
            hooks: feeHook
        });
        BalanceDelta delta = poolManager.swap(
            key,
            SwapParams({
                zeroForOne: true,
                amountSpecified: -int256(stakeWei),
                sqrtPriceLimitX96: TickMath.MIN_SQRT_PRICE + 1
            }),
            ""
        );
        // A pool that runs out fills a part, and the rest of the ETH would stay here.
        if (int256(delta.amount0()) != -int256(stakeWei) || delta.amount1() <= 0) revert Slippage();
        uint256 bought = uint128(delta.amount1());
        poolManager.settle{value: stakeWei}();
        poolManager.take(key.currency1, address(this), bought);
        return abi.encode(bought);
    }

    // ----- The citizen's MOONEY -----

    /// @notice Lock the MOONEY held for the caller as their vMOONEY. They need
    ///         an open vMOONEY lock that runs until about `held.releaseAt`, and
    ///         an approval for vMOONEY to take that much MOONEY.
    function lockHeldMooney() external nonReentrant {
        Held memory mine = _takeHeld();
        _lock(msg.sender, mine.amount, mine.releaseAt);
        emit Stake(msg.sender, mine.amount, true);
    }

    /// @notice Take the held MOONEY unlocked, once it has waited about as long
    ///         as a lock would have lasted. So nobody's MOONEY is stuck here if
    ///         they never lock it, or if vMOONEY ever stops accepting them.
    function releaseHeldMooney() external nonReentrant {
        Held memory mine = _takeHeld();
        if (block.timestamp < mine.releaseAt) revert StillHeld(mine.releaseAt);
        mooney.safeTransfer(msg.sender, mine.amount);
        emit MooneyReleased(msg.sender, mine.amount);
    }

    function _takeHeld() internal returns (Held memory mine) {
        mine = held[msg.sender];
        if (mine.amount == 0) revert NothingHeld();
        delete held[msg.sender];
    }

    /// @dev vMOONEY lets nobody open a lock for someone else, and a new lock
    ///      needs some MOONEY in the wallet. So whoever has no suitable lock gets
    ///      `SEED` to open one with, and the rest waits here.
    ///
    ///      With MOONEY from an earlier purchase still waiting, the date becomes
    ///      the average of the two, weighted by amount. Taking the later date
    ///      would let every early renewal put all of it off for another year.
    function _lockOrHold(address to, uint256 bought) internal {
        Held memory mine = held[to];
        uint256 amount = mine.amount + bought;
        uint256 releaseAt =
            (uint256(mine.amount) * mine.releaseAt + bought * (block.timestamp + ONE_YEAR) + amount - 1) / amount;
        try this.lockFor(to, amount, releaseAt) {
            delete held[to];
            emit Stake(to, amount, true);
            return;
        } catch {}
        if (mooney.balanceOf(to) < SEED) {
            uint256 seed = amount < SEED ? amount : SEED;
            amount -= seed;
            mooney.safeTransfer(to, seed);
        }
        held[to] = Held(uint192(amount), uint64(releaseAt));
        emit MooneyHeld(to, bought, amount, releaseAt);
    }

    /// @dev Only for `_lockOrHold`. As a call of its own, a deposit that fails
    ///      also takes back the transfer before it.
    function lockFor(address to, uint256 amount, uint256 releaseAt) external {
        if (msg.sender != address(this)) revert OnlySelf();
        _lock(to, amount, releaseAt);
    }

    /// @dev `deposit_for` takes the MOONEY from the citizen's own wallet, so it
    ///      passes through there. A lock ends on a whole week, hence the slack.
    function _lock(address to, uint256 amount, uint256 releaseAt) internal {
        (, uint256 end) = ve.locked(to);
        if (end + 1 weeks < releaseAt || end <= block.timestamp) revert LockTooShort(end, releaseAt);
        mooney.safeTransfer(to, amount);
        ve.deposit_for(to, amount);
    }
}
