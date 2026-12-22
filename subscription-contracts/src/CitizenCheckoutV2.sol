// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

interface IMoonDAOCitizen {
    function getRenewalPrice(address owner, uint64 duration) external view returns (uint256);

    function ownerOf(uint256 tokenId) external view returns (address);

    function balanceOf(address owner) external view returns (uint256);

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
    function deposit() external payable;
    function withdraw(uint256 amount) external;
    function approve(address spender, uint256 amount) external returns (bool);
}

interface ISwapRouter {
    struct ExactInputSingleParams {
        address tokenIn;
        address tokenOut;
        uint24 fee;
        address recipient;
        uint256 amountIn;
        uint256 amountOutMinimum;
        uint160 sqrtPriceLimitX96;
    }

    struct ExactOutputSingleParams {
        address tokenIn;
        address tokenOut;
        uint24 fee;
        address recipient;
        uint256 amountOut;
        uint256 amountInMaximum;
        uint160 sqrtPriceLimitX96;
    }

    function exactInputSingle(ExactInputSingleParams calldata params) external payable returns (uint256 amountOut);

    function exactOutputSingle(ExactOutputSingleParams calldata params) external payable returns (uint256 amountIn);
}

interface IVotingEscrow {
    function locked(address addr) external view returns (int128 amount, uint256 end);

    function deposit_for(address addr, uint256 value) external;
}

/// @title CitizenCheckoutV2
/// @notice CitizenCheckout plus referral rewards. Charges 4/3 of the citizen
///         renewal price. Three quarters renew the NFT (and are forwarded to
///         the treasury by MoonDAOCitizen). The last quarter buys MOONEY for
///         the citizen — unless a valid referrer is named, in which case
///         `referralBps` of the wallet total is paid to the referrer in ETH
///         first and only the rest of the quarter buys MOONEY. The treasury
///         share and the wallet price never change with a referral.
///
///         Payment is ETH, or any owner-listed stablecoin: a stable payment
///         is swapped for exactly the ETH total up front (leftovers refunded
///         to the payer) and then settles identically to an ETH payment.
contract CitizenCheckoutV2 is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint64 public constant ONE_YEAR = 365 days;

    /// @notice Caps the referral reward at the stake quarter so it can never
    ///         touch the treasury share.
    uint256 public constant MAX_REFERRAL_BPS = 250;

    IMoonDAOCitizen public immutable citizen;
    ISwapRouter public immutable swapRouter;
    IWETH9 public immutable weth;
    IERC20 public immutable mooney;
    IVotingEscrow public immutable ve;
    uint24 public immutable poolFee;

    /// @notice May call `mintSponsored` (the gas-sponsor key for free and partial invites).
    address public sponsor;

    bool public paused;

    /// @notice Referral reward in parts per thousand of the wallet total.
    ///         100 = 10% of what the wallet pays, taken from the MOONEY quarter.
    uint256 public referralBps = 100;

    /// @notice Cumulative ETH paid to each referrer, for display.
    mapping(address => uint256) public referralEarnings;

    /// @notice Fee tier of the token/WETH pool a payment token is swapped
    ///         through. Zero means the token is not accepted.
    mapping(address => uint24) public paymentTokenPoolFee;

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

    event Stake(address indexed citizen, uint256 mooneyAmount, bool locked);
    event ReferralReward(address indexed referrer, address indexed citizen, uint256 tokenId, uint256 amount);
    event ReferralBpsUpdated(uint256 referralBps);
    event SponsorUpdated(address sponsor);
    event Paused(bool paused);
    event PaymentTokenUpdated(address indexed token, uint24 poolFee);
    event TokenPayment(address indexed payer, address indexed token, uint256 amountIn, uint256 ethOut);

    error PausedCheckout();
    error PaymentTooLow(uint256 required, uint256 sent);
    error NotSponsor();
    error Slippage();
    error ReferralBpsTooHigh();
    error TokenNotAccepted(address token);
    error UnexpectedEth();

    constructor(
        address owner_,
        address citizen_,
        address swapRouter_,
        address weth_,
        address mooney_,
        address ve_,
        address sponsor_,
        uint24 poolFee_
    ) Ownable(owner_) {
        require(owner_ != address(0) && citizen_ != address(0), "address");
        require(swapRouter_ != address(0) && weth_ != address(0), "address");
        require(mooney_ != address(0) && ve_ != address(0), "address");
        citizen = IMoonDAOCitizen(citizen_);
        swapRouter = ISwapRouter(swapRouter_);
        weth = IWETH9(weth_);
        mooney = IERC20(mooney_);
        ve = IVotingEscrow(ve_);
        sponsor = sponsor_;
        poolFee = poolFee_;
    }

    /// @notice Treasury share, stake share, and wallet total for `who` over `duration`.
    function quote(address who, uint64 duration) public view returns (uint256 treasury, uint256 stake, uint256 total) {
        treasury = citizen.getRenewalPrice(who, duration);
        if (treasury == 0) return (0, 0, 0);
        total = (treasury * 4) / 3;
        stake = total - treasury;
    }

    /// @notice Reward a mint referred by `referrer` would pay, zero when the
    ///         referrer does not qualify. A referrer must hold a citizen NFT
    ///         and cannot be the new citizen.
    function referralRewardFor(address referrer, address to, uint256 total) public view returns (uint256) {
        if (referrer == address(0) || referrer == to) return 0;
        if (citizen.balanceOf(referrer) == 0) return 0;
        return (total * referralBps) / 1000;
    }

    function mint(Profile calldata profile, uint256 minMooneyOut) external payable nonReentrant returns (uint256 tokenId) {
        return _mintWithReferrer(profile, minMooneyOut, address(0));
    }

    /// @notice Mint with a referral. An invalid referrer (zero, the new
    ///         citizen, or not a citizen) earns nothing and the mint proceeds
    ///         exactly like an unreferred one, so a stale link never blocks a
    ///         signup.
    function mint(Profile calldata profile, uint256 minMooneyOut, address referrer)
        external
        payable
        nonReentrant
        returns (uint256 tokenId)
    {
        return _mintWithReferrer(profile, minMooneyOut, referrer);
    }

    /// @notice Mint paid in an owner-listed stablecoin instead of ETH. Pulls
    ///         up to `maxTokenIn` of `token` from the caller, swaps it for
    ///         exactly the ETH total, refunds the unswapped remainder, and
    ///         then settles identically to an ETH mint — including the
    ///         referral reward, which is still paid to the referrer in ETH.
    function mintWithToken(
        Profile calldata profile,
        uint256 minMooneyOut,
        address referrer,
        address token,
        uint256 maxTokenIn
    ) external nonReentrant returns (uint256 tokenId) {
        if (paused) revert PausedCheckout();
        (uint256 treasury, , uint256 total) = quote(profile.to, ONE_YEAR);
        if (treasury == 0) return _mint(profile, 0);
        _payInToken(token, maxTokenIn, total);
        return _settleMint(profile, minMooneyOut, referrer, treasury, total, total);
    }

    function _mintWithReferrer(Profile calldata profile, uint256 minMooneyOut, address referrer)
        internal
        returns (uint256 tokenId)
    {
        if (paused) revert PausedCheckout();
        (uint256 treasury, , uint256 total) = quote(profile.to, ONE_YEAR);
        if (treasury == 0) {
            tokenId = _mint(profile, 0);
            _refund(msg.sender, msg.value);
            return tokenId;
        }
        if (msg.value < total) revert PaymentTooLow(total, msg.value);
        return _settleMint(profile, minMooneyOut, referrer, treasury, total, msg.value);
    }

    /// @dev Settles a fully funded mint: `paidWei` of ETH is already in hand
    ///      (`msg.value` for ETH payments, `total` for token payments).
    function _settleMint(
        Profile calldata profile,
        uint256 minMooneyOut,
        address referrer,
        uint256 treasury,
        uint256 total,
        uint256 paidWei
    ) internal returns (uint256 tokenId) {
        tokenId = _mint(profile, treasury);
        uint256 stake = paidWei - treasury;
        uint256 reward = referralRewardFor(referrer, profile.to, total);
        if (reward > 0) {
            // A referrer that cannot receive ETH forfeits the reward to the
            // citizen's MOONEY stake instead of blocking the mint.
            (bool ok,) = referrer.call{value: reward}("");
            if (ok) {
                stake -= reward;
                referralEarnings[referrer] += reward;
                emit ReferralReward(referrer, profile.to, tokenId, reward);
            }
        }
        _buyAndDeliver(profile.to, stake, minMooneyOut);
    }

    function renew(uint256 tokenId, uint64 duration, uint256 minMooneyOut) external payable nonReentrant {
        if (paused) revert PausedCheckout();
        address owner = citizen.ownerOf(tokenId);
        (uint256 treasury, , uint256 total) = quote(owner, duration);
        if (treasury == 0) {
            citizen.renewSubscription{value: 0}(tokenId, duration);
            _refund(msg.sender, msg.value);
            return;
        }
        if (msg.value < total) revert PaymentTooLow(total, msg.value);
        citizen.renewSubscription{value: treasury}(tokenId, duration);
        _buyAndDeliver(owner, msg.value - treasury, minMooneyOut);
    }

    /// @notice Renew paid in an owner-listed stablecoin. The stake still goes
    ///         to the token owner, whoever pays.
    function renewWithToken(
        uint256 tokenId,
        uint64 duration,
        uint256 minMooneyOut,
        address token,
        uint256 maxTokenIn
    ) external nonReentrant {
        if (paused) revert PausedCheckout();
        address owner = citizen.ownerOf(tokenId);
        (uint256 treasury, , uint256 total) = quote(owner, duration);
        if (treasury == 0) {
            citizen.renewSubscription{value: 0}(tokenId, duration);
            return;
        }
        _payInToken(token, maxTokenIn, total);
        citizen.renewSubscription{value: treasury}(tokenId, duration);
        _buyAndDeliver(owner, total - treasury, minMooneyOut);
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

    /// @notice Sponsor path for free and partial invites. `stakeWei` is the
    ///         amount of this payment that buys MOONEY. The rest of `msg.value`
    ///         above the treasury price is refunded to the sponsor. A free
    ///         invite passes `stakeWei = 0`.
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
        if (stakeWei > 0) _buyAndDeliver(profile.to, stakeWei, minMooneyOut);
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

    function setReferralBps(uint256 referralBps_) external onlyOwner {
        if (referralBps_ > MAX_REFERRAL_BPS) revert ReferralBpsTooHigh();
        referralBps = referralBps_;
        emit ReferralBpsUpdated(referralBps_);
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
        // The whole quarter can go to a referrer when referralBps is at its
        // maximum, and the router reverts on a zero-amount swap.
        if (stakeWei == 0) {
            emit Stake(to, 0, false);
            return;
        }
        if (minMooneyOut == 0) revert Slippage();
        weth.deposit{value: stakeWei}();
        require(weth.approve(address(swapRouter), stakeWei), "approve");
        uint256 bought = swapRouter.exactInputSingle(
            ISwapRouter.ExactInputSingleParams({
                tokenIn: address(weth),
                tokenOut: address(mooney),
                fee: poolFee,
                recipient: address(this),
                amountIn: stakeWei,
                amountOutMinimum: minMooneyOut,
                sqrtPriceLimitX96: 0
            })
        );
        mooney.safeTransfer(to, bought);
        bool locked = _tryLock(to, bought);
        emit Stake(to, bought, locked);
    }

    /// @dev vMOONEY `deposit_for` pulls MOONEY from the citizen, and only into
    ///      a lock that is already open. A first lock is a later signature from
    ///      that wallet (`create_lock`).
    function _tryLock(address to, uint256 amount) internal returns (bool locked) {
        try ve.locked(to) returns (int128 lockedAmount, uint256 end) {
            if (lockedAmount <= 0 || end <= block.timestamp) return false;
            if (mooney.allowance(to, address(ve)) < amount) return false;
            try ve.deposit_for(to, amount) {
                return true;
            } catch {
                return false;
            }
        } catch {
            return false;
        }
    }
}
