// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {VmSafe} from "forge-std/Vm.sol";
import {CitizenCheckoutV2} from "../src/CitizenCheckoutV2.sol";
import {CitizenCheckoutV3, IMoonDAOCitizen} from "../src/CitizenCheckoutV3.sol";
import {CrossChainCheckoutAdapter} from "../src/CrossChainCheckoutAdapter.sol";
import {CrossChainMinter} from "../src/CrossChainMinter.sol";
import {Origin} from "@layerzerolabs/oapp-evm/contracts/oapp/OApp.sol";
import {LzDelivery} from "./CrossChainCheckoutAdapter.t.sol";
import {SafeBatchScript} from "../script/SafeBatchScript.sol";
import {PrintTeamPricingSafeBatch} from "../script/PrintTeamPricingSafeBatch.s.sol";
import {PrintCheckoutV3SafeBatch} from "../script/PrintCheckoutV3SafeBatch.s.sol";
import {PrintCitizenPriceLockSafeBatch} from "../script/PrintCitizenPriceLockSafeBatch.s.sol";
import {PrintMooneyLiquiditySafeBatch} from "../script/PrintMooneyLiquiditySafeBatch.s.sol";

interface ISafe {
    function getOwners() external view returns (address[] memory);
    function getThreshold() external view returns (uint256);
    function nonce() external view returns (uint256);
    function approveHash(bytes32 hash) external;
    function getTransactionHash(address, uint256, bytes calldata, uint8, uint256, uint256, uint256, address, address, uint256)
        external
        view
        returns (bytes32);
    function execTransaction(address, uint256, bytes calldata, uint8, uint256, uint256, uint256, address, address payable, bytes memory)
        external
        payable
        returns (bool);
}

interface ICitizenLive is IMoonDAOCitizen {
    function expiresAt(uint256 tokenId) external view returns (uint64);
    function setApprovalForAll(address operator, bool approved) external;
    function cancelSubscription(uint256 tokenId) external payable;
    function setWhitelist(address whitelist) external;
    function setPricePerSecond(uint256 pricePerSecond) external;
    function transferFrom(address from, address to, uint256 tokenId) external;
}

interface ITeamLive {
    function pricePerSecond() external view returns (uint256);
    function discount() external view returns (uint256);
    function getRenewalPrice(address sender, uint64 duration) external view returns (uint256);
    function renewSubscription(address sender, uint256 tokenId, uint64 duration) external payable;
    function expiresAt(uint256 tokenId) external view returns (uint64);
    function setPricePerSecond(uint256 pricePerSecond) external;
    function setDiscount(uint256 discount) external;
}

interface ITeamCreatorLive {
    struct HatURIs {
        string adminHatURI;
        string managerHatURI;
        string memberHatURI;
    }

    struct TeamMetadata {
        string name;
        string bio;
        string image;
        string twitter;
        string communications;
        string website;
        string _view;
        string formId;
    }

    function createMoonDAOTeam(HatURIs memory, TeamMetadata calldata, address[] memory)
        external
        payable
        returns (uint256 tokenId, uint256 childHatId);
}

interface IList {
    function isWhitelisted(address who) external view returns (bool);
    function addToWhitelist(address who) external;
    function removeFromWhitelist(address who) external;
}

interface IERC20Like {
    function balanceOf(address who) external view returns (uint256);
    function approve(address spender, uint256 amount) external returns (bool);
    function allowance(address owner, address spender) external view returns (uint256);
}

/// @dev Stands for a smart contract wallet: it has code and can hold an NFT.
contract SmartWallet {
    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) {
        return this.onERC721Received.selector;
    }
}

interface IPool {
    function slot0() external view returns (uint160, int24, uint16, uint16, uint16, uint8, bool);
}

interface IPositions {
    function balanceOf(address who) external view returns (uint256);
    function tokenOfOwnerByIndex(address who, uint256 index) external view returns (uint256);
    function positions(uint256 id)
        external
        view
        returns (uint96, address, address, address, uint24, int24, int24, uint128, uint256, uint256, uint128, uint128);
    function decreaseLiquidity(DecreaseParams calldata) external payable returns (uint256, uint256);
    function collect(CollectParams calldata) external payable returns (uint256, uint256);

    struct DecreaseParams {
        uint256 tokenId;
        uint128 liquidity;
        uint256 amount0Min;
        uint256 amount1Min;
        uint256 deadline;
    }

    struct CollectParams {
        uint256 tokenId;
        address recipient;
        uint128 amount0Max;
        uint128 amount1Max;
    }
}

interface IVe {
    function create_lock(uint256 value, uint256 unlockTime) external;
    function withdraw() external;
    function balanceOf(address who) external view returns (uint256);
    function locked(address who) external view returns (int128, uint256);
}

interface IRouter02 {
    struct Params {
        address tokenIn;
        address tokenOut;
        uint24 fee;
        address recipient;
        uint256 amountIn;
        uint256 amountOutMinimum;
        uint160 sqrtPriceLimitX96;
    }

    function exactInputSingle(Params calldata params) external payable returns (uint256);
}

interface ILzEndpoint {
    function verify(Origin calldata origin, address receiver, bytes32 payloadHash) external;
    function lzReceive(Origin calldata origin, address receiver, bytes32 guid, bytes calldata message, bytes calldata extra)
        external
        payable;
    function getReceiveLibrary(address receiver, uint32 eid) external view returns (address, bool);
    function inboundNonce(address receiver, uint32 eid, bytes32 sender) external view returns (uint64);
}

interface IFeed {
    function latestAnswer() external view returns (int256);
}

/// @notice Runs the pricing batches through the live Safes with the owners they
///         need, then buys everything they change the price of.
///         `-vv` prints where every payment went.
///
///   forge test --match-path test/PricingBatchesFork.t.sol \
///     --fork-url https://arb1.arbitrum.io/rpc -vv
///
///         Each batch is skipped once it has been executed for real.
contract PricingBatchesForkTest is LzDelivery {
    ISafe constant ADMIN = ISafe(0x29B0D7d7f0C88Ce0DF1De5888b37B90A6faF75cB);
    address constant MULTI_SEND = 0x40A2aCCbd92BCA938b02010E17A5b8929b49130D; // MultiSendCallOnly 1.3.0
    address constant TREASURY = 0xAF26a002d716508b7e375f1f620338442F5470c0;
    ICitizenLive constant CITIZEN = ICitizenLive(0x6E464F19e0fEF3DB0f3eF9FD3DA91A297DbFE002);
    ITeamLive constant TEAM = ITeamLive(0xAB2C354eC32880C143e87418f80ACc06334Ff55F);
    ITeamCreatorLive constant TEAM_CREATOR = ITeamCreatorLive(0xb11017A04dB4503066Bfbb8acB6a71Fc26869C9d);
    IList constant OLD_TEAM_LIST = IList(0x96E054924258E51d8e3b3aB8A6A27920f6cE53ee);
    IList constant INVITES = IList(0x755D48e6C3744B723bd0326C57F99A92a3Ca3287);
    address constant SIGNER = 0xb206325E6562517532686dFeeEaD4C104D9F5d32;
    CitizenCheckoutV2 constant V2 = CitizenCheckoutV2(payable(0xf4C5B94d830A64fC05b314fEfD722d70d8C97DD2));
    CitizenCheckoutV2 constant V1 = CitizenCheckoutV2(payable(0xdCad6AD8B576FbD113e17dDB50C924453DE1D04D));
    address constant V2_ALLOWLIST = 0x1fA6bC5f3eB907e346FD616480D38C0Af590d3ca;
    IERC20Like constant MOONEY = IERC20Like(0x1Fa56414549BdccBB09916f61f0A5827f779a85c);
    IERC20Like constant USDC = IERC20Like(0xaf88d065e77c8cC2239327C5EDb3A432268e5831);
    IFeed constant FEED = IFeed(0x639Fe6ab55C921f74e7fac1ee960C0B6293ba612);

    uint64 constant YEAR = 365 days;
    string constant TEAM_FILE = "script/safe-tx-team-pricing-batch.json";
    ISafe constant TREASURY_SAFE = ISafe(TREASURY);
    IVe constant VE = IVe(0xB255c74F8576f18357cE6184DA033c6d93C71899);
    IPositions constant POSITIONS = IPositions(0xC36442b4a4522E871399CD717aBDD847Ab11FE88);
    IRouter02 constant ROUTER = IRouter02(0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45);
    address constant WETH = 0x82aF49447D8a07e3bd95BD0d56f35241523fBab1;

    CitizenCheckoutV3 v3;
    address v3Adapter;
    address buyer = makeAddr("pricing-fork-buyer");
    address friend = makeAddr("pricing-fork-friend");
    address referrer = makeAddr("pricing-fork-referrer");

    function setUp() public {
        string memory rpc = vm.envOr("ARBITRUM_RPC_URL", string(""));
        if (bytes(rpc).length != 0) vm.createSelectFork(rpc);
        if (!_onArbitrum()) return;
        vm.deal(buyer, 100 ether);
        vm.deal(friend, 100 ether);
        // The signer pays from its own balance. This is not about topping it up.
        vm.deal(SIGNER, 1 ether);
    }

    function _onArbitrum() internal view returns (bool) {
        return block.chainid == 42161 && address(CITIZEN).code.length > 0;
    }

    function _teamReady() internal view returns (bool) {
        return _onArbitrum() && TEAM.pricePerSecond() == 11415525114;
    }

    function _citizenReady() internal returns (bool) {
        if (!_onArbitrum()) return false;
        PrintCheckoutV3SafeBatch script = new PrintCheckoutV3SafeBatch();
        script.build(_usdNow());
        address predicted = script.checkout();
        return predicted.code.length == 0 || CitizenCheckoutV3(payable(predicted)).yearPriceWei() == 0;
    }

    // ----- The Safe -----

    /// @dev What the Safe app does: one MultiSend, approved by two owners.
    function _exec(ISafe safe, address to, bytes memory data, uint8 operation) internal {
        bytes32 hash = safe.getTransactionHash(to, 0, data, operation, 0, 0, 0, address(0), address(0), safe.nonce());
        address[] memory owners = safe.getOwners();
        uint256 threshold = safe.getThreshold();
        // The Safe wants signatures sorted by owner.
        for (uint256 i = 0; i < owners.length; i++) {
            for (uint256 j = i + 1; j < owners.length; j++) {
                if (owners[j] < owners[i]) (owners[i], owners[j]) = (owners[j], owners[i]);
            }
        }
        bytes memory signatures;
        for (uint256 i = 0; i < threshold; i++) {
            vm.prank(owners[i]);
            safe.approveHash(hash);
            signatures = abi.encodePacked(signatures, uint256(uint160(owners[i])), uint256(0), uint8(1));
        }
        assertTrue(
            safe.execTransaction(to, 0, data, operation, 0, 0, 0, address(0), payable(0), signatures), "Safe transaction failed"
        );
    }

    function _multiSend(bytes memory packed) internal {
        assertEq(ADMIN.getThreshold(), 2);
        _multiSendFrom(ADMIN, packed);
    }

    function _multiSendFrom(ISafe safe, bytes memory packed) internal {
        _exec(safe, MULTI_SEND, abi.encodeWithSignature("multiSend(bytes)", packed), 1);
    }

    function _pack(address to, bytes memory data) internal pure returns (bytes memory) {
        return _pack(to, 0, data);
    }

    function _pack(address to, uint256 value, bytes memory data) internal pure returns (bytes memory) {
        return abi.encodePacked(uint8(0), to, value, data.length, data);
    }

    function _runFile(string memory file) internal {
        string memory json = vm.readFile(file);
        bytes memory packed;
        for (uint256 i = 0; vm.keyExistsJson(json, _tx(i)); i++) {
            packed = abi.encodePacked(
                packed,
                _pack(
                    vm.parseJsonAddress(json, string.concat(_tx(i), ".to")),
                    vm.parseJsonBytes(json, string.concat(_tx(i), ".data"))
                )
            );
        }
        _multiSend(packed);
    }

    function _runCalls(SafeBatchScript script) internal {
        SafeBatchScript.Call[] memory calls = script.batch();
        bytes memory packed;
        for (uint256 i = 0; i < calls.length; i++) {
            packed = abi.encodePacked(packed, _pack(calls[i].to, calls[i].value, calls[i].data));
        }
        _multiSendFrom(ISafe(script.safe()), packed);
    }

    function _tx(uint256 i) internal pure returns (string memory) {
        return string.concat(".transactions[", vm.toString(i), "]");
    }

    function _openV3() internal {
        PrintCheckoutV3SafeBatch script = new PrintCheckoutV3SafeBatch();
        script.build(_usdNow());
        v3 = CitizenCheckoutV3(payable(script.checkout()));
        v3Adapter = script.adapter();
        _runCalls(script);
    }

    // ----- Measuring -----

    struct Before {
        uint256 treasury;
        uint256 referrer;
        uint256 mooney;
        address citizen;
    }

    function _before(address citizen) internal view returns (Before memory) {
        return Before(TREASURY.balance, referrer.balance, _mooneyOf(citizen), citizen);
    }

    /// @dev What is in the wallet, held for it, and locked.
    function _mooneyOf(address who) internal view returns (uint256) {
        (uint192 waiting,) = v3.held(who);
        (int128 locked,) = VE.locked(who);
        return MOONEY.balanceOf(who) + waiting + uint128(locked);
    }

    /// @dev Prints and checks one Citizen payment of `total` wei.
    function _split(string memory what, Before memory b, uint256 total) internal view {
        uint256 toTreasury = TREASURY.balance - b.treasury;
        uint256 toReferrer = referrer.balance - b.referrer;
        uint256 toMooney = total - toTreasury - toReferrer;
        assertEq(address(v3).balance, 0, "ETH left in the checkout");
        if (total > 0) assertGt(_mooneyOf(b.citizen), b.mooney, "no MOONEY");
        console.log(
            string.concat(
                what, ": paid ", _usd(total), " = ", _usd(toTreasury), " treasury + ", _usd(toMooney), " MOONEY + ",
                _usd(toReferrer), " referrer"
            )
        );
    }

    function _usd(uint256 weiAmount) internal view returns (string memory) {
        uint256 cents = (weiAmount * uint256(FEED.latestAnswer()) / 1e18 + 5e5) / 1e6;
        string memory fraction = vm.toString(cents % 100);
        return string.concat("$", vm.toString(cents / 100), cents % 100 < 10 ? ".0" : ".", fraction);
    }

    function _profile(address to) internal pure returns (CitizenCheckoutV3.Profile memory) {
        return CitizenCheckoutV3.Profile(to, "Ada Lovelace", "bio", "ipfs://img", "Earth", "ada", "ada_l", "https://a.example", "public", "form-99");
    }

    function _v2Profile(address to) internal pure returns (CitizenCheckoutV2.Profile memory) {
        return CitizenCheckoutV2.Profile(to, "Ada Lovelace", "bio", "ipfs://img", "Earth", "ada", "ada_l", "https://a.example", "public", "form-99");
    }

    /// @dev A real citizen from before the batch who is not on the free list.
    function _existing(bool lapsed) internal view returns (uint256 tokenId, address owner) {
        for (uint256 id = CITIZEN.totalSupply(); id > 0; id--) {
            owner = CITIZEN.ownerOf(id - 1);
            if ((CITIZEN.expiresAt(id - 1) < block.timestamp) == lapsed && !INVITES.isWhitelisted(owner)) {
                return (id - 1, owner);
            }
        }
        revert("no such citizen");
    }

    /// @dev Exactly what the server does for a free invite, and for a trial the
    ///      steps in ui/lib/citizen/trialSettlement.ts.
    function _serverMint(address to, bool trial) internal returns (uint256 tokenId) {
        if (trial) {
            vm.prank(to);
            CITIZEN.setApprovalForAll(SIGNER, true);
        }
        vm.startPrank(SIGNER);
        INVITES.addToWhitelist(to);
        assertEq(CITIZEN.getRenewalPrice(to, YEAR), 0);
        tokenId = v3.mintSponsored(_profile(to), 0, 1);
        if (trial) {
            CITIZEN.cancelSubscription(tokenId);
            CITIZEN.renewSubscription(tokenId, 30 days);
            INVITES.removeFromWhitelist(to);
        }
        vm.stopPrank();
    }

    // ----- Team batch -----

    function _createTeam(address creator, uint256 price) internal returns (uint256 tokenId) {
        vm.prank(creator);
        (tokenId,) = TEAM_CREATOR.createMoonDAOTeam{value: price}(
            ITeamCreatorLive.HatURIs("ipfs://a", "ipfs://b", "ipfs://c"),
            ITeamCreatorLive.TeamMetadata("Team", "bio", "ipfs://img", "", "", "", "public", "form"),
            new address[](0)
        );
    }

    function testForkTeamBatch() public {
        if (!_teamReady()) return;
        _runFile(TEAM_FILE);
        uint256 full = TEAM.getRenewalPrice(buyer, YEAR);

        // Everyone pays the same. That includes wallets on the list the contract
        // still has, which a discount would bring back to life.
        address[] memory owners = ADMIN.getOwners();
        uint256 listed;
        for (uint256 i = 0; i < owners.length; i++) {
            if (OLD_TEAM_LIST.isWhitelisted(owners[i])) listed++;
            assertEq(TEAM.getRenewalPrice(owners[i], YEAR), full);
        }
        assertGt(listed, 0);

        uint256 t = TREASURY.balance;
        uint256 team = _createTeam(buyer, full);
        console.log("New Team: paid", _usd(full), "treasury", _usd(TREASURY.balance - t));
        assertEq(TREASURY.balance - t, full);
        vm.prank(buyer);
        TEAM.renewSubscription{value: full}(buyer, team, YEAR);
        console.log("Team renewal: paid", _usd(full), "treasury", _usd(TREASURY.balance - t - full));
        assertEq(TEAM.expiresAt(team), block.timestamp + 2 * YEAR);

        // Undo.
        _multiSend(_pack(address(TEAM), abi.encodeCall(ITeamLive.setPricePerSecond, (11415525114))));
        assertEq(TEAM.getRenewalPrice(buyer, YEAR), 11415525114 * uint256(YEAR));
    }

    /// @dev Naming another wallet, listed or not, never lowers the price.
    function testForkNamingAnotherWalletDoesNotLowerTheTeamPrice() public {
        if (!_teamReady()) return;
        _runFile(TEAM_FILE);
        uint256 full = TEAM.getRenewalPrice(buyer, YEAR);
        address[] memory owners = ADMIN.getOwners();
        for (uint256 i = 0; i < owners.length; i++) {
            vm.prank(buyer);
            vm.expectRevert();
            TEAM.renewSubscription{value: full - 1}(owners[i], 1, YEAR);
        }
    }

    /// @dev Why the batch has no `setDiscount`: with it, one listed wallet gives
    ///      every Team its price.
    function testForkWhyTheTeamDiscountStaysOff() public {
        if (!_teamReady()) return;
        _runFile(TEAM_FILE);
        uint256 full = TEAM.getRenewalPrice(buyer, YEAR);
        vm.prank(address(ADMIN));
        TEAM.setDiscount(601);
        address[] memory owners = ADMIN.getOwners();
        address listed;
        for (uint256 i = 0; i < owners.length; i++) {
            if (OLD_TEAM_LIST.isWhitelisted(owners[i])) listed = owners[i];
        }
        assertTrue(listed != address(0), "nobody listed");
        uint256 from = TEAM.expiresAt(1);
        if (from < block.timestamp) from = block.timestamp;
        vm.prank(buyer);
        TEAM.renewSubscription{value: full * 399 / 1000}(listed, 1, YEAR);
        assertEq(TEAM.expiresAt(1), from + YEAR);
    }

    // ----- Citizen batch -----

    function testForkCitizenBatchNewCitizens() public {
        if (!_citizenReady()) return;
        uint256 supply = CITIZEN.totalSupply();
        _openV3();
        assertEq(v3.firstNewTokenId(), supply);
        assertEq(v3.owner(), address(ADMIN));
        uint256 price = v3.yearPriceWei();

        Before memory b = _before(referrer);
        vm.deal(referrer, price);
        b.referrer = 0;
        vm.prank(referrer);
        uint256 id = v3.mint{value: price}(_profile(referrer), 1);
        _split("New Citizen, ETH, no referrer", b, price);
        assertEq(CITIZEN.ownerOf(id), referrer);

        b = _before(buyer);
        vm.prank(buyer);
        v3.mint{value: price}(_profile(buyer), 1, referrer);
        _split("New Citizen, ETH, referrer", b, price);
        assertEq(referrer.balance - b.referrer, v3.referralWei());

        _usdcMint("New Citizen, USDC, no referrer", makeAddr("pricing-fork-usdc-1"), address(0));
        _usdcMint("New Citizen, USDC, referrer", makeAddr("pricing-fork-usdc-2"), referrer);

        // Without a lock they can spend only the one MOONEY that opens it.
        assertEq(MOONEY.balanceOf(buyer), 1 ether);
        (uint192 waiting, uint64 releaseAt) = v3.held(buyer);
        assertGt(waiting, 1000 ether);
        assertEq(releaseAt, block.timestamp + YEAR);
    }

    /// @dev The citizen's own steps on the real vMOONEY, which decides who may
    ///      lock and for how long.
    function testForkACitizenLocksTheirMooneyAndCanVote() public {
        if (!_citizenReady()) return;
        _openV3();
        uint256 price = v3.yearPriceWei();
        vm.prank(buyer, buyer);
        uint256 id = v3.mint{value: price}(_profile(buyer), 1);
        uint256 mine = _mooneyOf(buyer);
        assertEq(VE.balanceOf(buyer), 0);

        vm.startPrank(buyer, buyer);
        MOONEY.approve(address(VE), type(uint256).max);
        VE.create_lock(1 ether, block.timestamp + YEAR);
        v3.lockHeldMooney();
        vm.stopPrank();
        (int128 locked,) = VE.locked(buyer);
        assertEq(uint128(locked), mine);
        assertEq(MOONEY.balanceOf(buyer), 0);
        assertEq(MOONEY.balanceOf(address(v3)), 0);
        // One year of the four that count in full, less up to a week.
        assertApproxEqRel(VE.balanceOf(buyer), mine / 4, 0.03e18);

        // The next renewal goes straight into the lock, if it is long enough.
        vm.prank(friend);
        v3.renew{value: price}(id, YEAR, 1, address(0));
        assertGt(_mooneyOf(buyer), mine);
        assertEq(MOONEY.balanceOf(buyer), 0);
        assertEq(MOONEY.balanceOf(address(v3)), 0);
    }

    /// @dev vMOONEY on Arbitrum accepts contract wallets too. And whoever never
    ///      locks gets all of it after a year.
    function testForkAContractWalletCanLockAndAnyoneCanWaitInstead() public {
        if (!_citizenReady()) return;
        _openV3();
        address smart = address(new SmartWallet());
        uint256 price = v3.yearPriceWei();
        vm.startPrank(buyer);
        v3.mint{value: price}(_profile(smart), 1);
        v3.mint{value: price}(_profile(buyer), 1);
        vm.stopPrank();
        uint256 mine = _mooneyOf(smart);
        vm.startPrank(smart, friend);
        MOONEY.approve(address(VE), type(uint256).max);
        VE.create_lock(1 ether, block.timestamp + YEAR);
        v3.lockHeldMooney();
        vm.stopPrank();
        (int128 locked,) = VE.locked(smart);
        assertEq(uint128(locked), mine);

        mine = _mooneyOf(buyer);
        vm.warp(block.timestamp + YEAR);
        vm.prank(buyer);
        v3.releaseHeldMooney();
        assertEq(MOONEY.balanceOf(buyer), mine);
        assertEq(MOONEY.balanceOf(address(v3)), 0);
    }

    function _usdcMint(string memory what, address who, address ref) internal {
        deal(address(USDC), who, 200e6);
        Before memory b = _before(who);
        vm.startPrank(who);
        USDC.approve(address(v3), 200e6);
        v3.mintWithToken(_profile(who), 1, ref, address(USDC), 200e6);
        vm.stopPrank();
        uint256 spent = 200e6 - USDC.balanceOf(who);
        console.log(string.concat("USDC spent, in millionths: ", vm.toString(spent)));
        assertEq(USDC.balanceOf(address(v3)), 0);
        _split(what, b, v3.yearPriceWei());
        assertEq(referrer.balance - b.referrer, ref == address(0) ? 0 : v3.referralWei());
    }

    function testForkCitizenBatchExistingCitizens() public {
        if (!_citizenReady()) return;
        _openV3();
        (uint256 id, address owner) = _existing(false);
        _renewTwice("Existing Citizen", id, owner);
        (id, owner) = _existing(true);
        _renewTwice("Lapsed Citizen coming back", id, owner);
    }

    function _renewTwice(string memory what, uint256 id, address owner) internal {
        uint256 from = CITIZEN.expiresAt(id);
        if (from < block.timestamp) from = block.timestamp;
        (uint256 treasury,, uint256 total) = v3.quote(owner, YEAR);
        // The same split as today.
        assertEq(treasury, CITIZEN.getRenewalPrice(owner, YEAR));
        assertEq(total, treasury * 4 / 3);
        assertLt(total, v3.yearPriceWei());

        Before memory b = _before(owner);
        vm.prank(buyer);
        v3.renew{value: total}(id, YEAR, 1, address(0));
        _split(string.concat(what, ", one more year at the old price"), b, total);

        (,, total) = v3.quote(owner, YEAR);
        assertEq(total, v3.yearPriceWei());
        b = _before(owner);
        vm.prank(buyer);
        v3.renew{value: total}(id, YEAR, 1, address(0));
        _split(string.concat(what, ", the year after that"), b, total);
        assertEq(CITIZEN.expiresAt(id), from + 2 * uint256(YEAR));
    }

    function testForkCitizenBatchInvitesAndTrials() public {
        if (!_citizenReady()) return;
        _openV3();
        uint256 price = v3.yearPriceWei();

        Before memory b = _before(friend);
        uint256 id = _serverMint(friend, false);
        _split("Free invite, minted by the server", b, 0);
        assertEq(CITIZEN.expiresAt(id), block.timestamp + YEAR);

        (, address member) = _existing(false);
        referrer = member;
        id = _serverMint(buyer, true);
        assertEq(CITIZEN.expiresAt(id), block.timestamp + 30 days);
        (,, uint256 total) = v3.quote(buyer, YEAR);
        assertEq(total, price);
        b = _before(buyer);
        vm.prank(buyer);
        v3.renew{value: price}(id, YEAR, 1, member);
        _split("Free trial, then a paid year with its referrer", b, price);
        assertEq(CITIZEN.expiresAt(id), block.timestamp + 30 days + YEAR);

        // A half-price invite, with the amounts ui/pages/api/mission/freeMint.ts sends.
        address half = makeAddr("pricing-fork-half");
        uint256 nftPrice = CITIZEN.getRenewalPrice(half, YEAR);
        uint256 stake = price / 2 / 4;
        b = _before(half);
        vm.prank(SIGNER);
        v3.mintSponsored{value: nftPrice + stake}(_profile(half), stake, 1);
        _split(
            string.concat("50% invite (the person sent the server ", _usd(price / 2), "), paid by the server"),
            b,
            nftPrice + stake
        );

        // What the batch cannot stop: paying the NFT contract directly.
        b = _before(buyer);
        vm.prank(buyer);
        CITIZEN.renewSubscription{value: nftPrice}(id, YEAR);
        console.log("Renewal sent straight to the NFT contract: paid", _usd(nftPrice), "treasury", _usd(TREASURY.balance - b.treasury));
    }

    function testForkOldCheckoutsSellNothingAndTheBatchCanBeUndone() public {
        if (!_citizenReady()) return;
        (uint256 id,) = _existing(false);
        _openV3();
        CitizenCheckoutV2[2] memory old = [V1, V2];
        for (uint256 i = 0; i < 2; i++) {
            vm.startPrank(buyer);
            vm.expectRevert(CitizenCheckoutV2.PausedCheckout.selector);
            old[i].mint{value: 1 ether}(_v2Profile(buyer), 1);
            vm.expectRevert(CitizenCheckoutV2.PausedCheckout.selector);
            old[i].renew{value: 1 ether}(id, YEAR, 1);
            vm.stopPrank();
            // Even unpaused, they are off the allowlist.
            vm.prank(address(ADMIN));
            old[i].setPaused(false);
            vm.prank(buyer);
            vm.expectRevert(bytes("Caller is not whitelisted"));
            old[i].mint{value: 1 ether}(_v2Profile(buyer), 1);
            vm.prank(address(ADMIN));
            old[i].setPaused(true);
        }

        _undoV3();
        (,, uint256 total) = V2.quote(buyer, YEAR);
        vm.startPrank(buyer);
        V2.mint{value: total}(_v2Profile(buyer), 1);
        V2.renew{value: total}(id, YEAR, 1);
        vm.expectRevert(CitizenCheckoutV3.PausedCheckout.selector);
        v3.renew{value: 1 ether}(id, YEAR, 1, address(0));
        vm.stopPrank();
    }

    /// @dev The calls of undo-checkout-v3.json. Setting the NFT price matters
    ///      after a price lock or a batch made at a high ETH price.
    function _undoV3() internal {
        _multiSend(
            abi.encodePacked(
                _pack(address(v3), abi.encodeCall(CitizenCheckoutV3.setPaused, (true))),
                _pack(address(CITIZEN), abi.encodeCall(ICitizenLive.setPricePerSecond, (856165313))),
                _pack(address(CITIZEN), abi.encodeCall(ICitizenLive.setWhitelist, (V2_ALLOWLIST))),
                _pack(address(V2), abi.encodeCall(CitizenCheckoutV2.setPaused, (false)))
            )
        );
    }

    function _lockPrice() internal {
        PrintCitizenPriceLockSafeBatch lock = new PrintCitizenPriceLockSafeBatch();
        lock.build(address(v3));
        _runCalls(lock);
    }

    function _usdNow() internal view returns (uint256) {
        return uint256(FEED.latestAnswer());
    }

    function runCalls(SafeBatchScript script) external {
        _runCalls(script);
    }

    /// @dev Anyone can send one of the deployments first, which makes that step
    ///      fail. Nothing of the batch may stick, and a new file must work.
    function testForkABatchThatFailsHalfWayChangesNothing() public {
        if (!_citizenReady()) return;
        uint256 usd = _usdNow();
        PrintCheckoutV3SafeBatch script = new PrintCheckoutV3SafeBatch();
        script.build(usd);
        SafeBatchScript.Call[] memory calls = script.batch();
        if (calls.length != 9) return; // Another length: high ETH price, or sent for real.
        address adapter = script.adapter();
        // Only the third step is front-run, so two steps succeed before it fails.
        (bool ok,) = calls[2].to.call(calls[2].data);
        assertTrue(ok);
        assertGt(adapter.code.length, 0);

        uint256 nonce = ADMIN.nonce();
        vm.expectRevert(bytes("GS013"));
        // The failed deployment burns the gas it is given.
        this.runCalls{gas: 60_000_000}(script);
        assertEq(ADMIN.nonce(), nonce);
        assertEq(script.checkout().code.length, 0);
        // The old checkout still sells.
        (,, uint256 total) = V2.quote(buyer, YEAR);
        vm.prank(buyer);
        V2.mint{value: total}(_v2Profile(buyer), 1);

        PrintCheckoutV3SafeBatch again = new PrintCheckoutV3SafeBatch();
        again.build(usd);
        assertEq(again.batch().length, 8);
        _runCalls(again);
        v3 = CitizenCheckoutV3(payable(again.checkout()));
        uint256 price = v3.yearPriceWei();
        vm.prank(friend);
        v3.mint{value: price}(_profile(friend), 1);
        // Whoever joined at the old price just before the batch is existing.
        assertTrue(v3.getsOldPrice(CITIZEN.getOwnedToken(buyer)));
        assertFalse(v3.getsOldPrice(CITIZEN.getOwnedToken(friend)));
    }

    function testForkABatchAfterAnUndoOpensTheCheckoutAgain() public {
        if (!_citizenReady()) return;
        _openV3();
        _lockPrice();
        uint256 cutoff = v3.firstNewTokenId();
        _undoV3();
        (,, uint256 total) = V2.quote(buyer, YEAR);
        assertEq(total, 856165313 * uint256(YEAR) * 4 / 3);
        vm.prank(buyer);
        V2.mint{value: total}(_v2Profile(buyer), 1);

        PrintCheckoutV3SafeBatch script = new PrintCheckoutV3SafeBatch();
        script.build(_usdNow());
        _runCalls(script);
        assertFalse(v3.paused());
        assertTrue(V2.paused());
        assertEq(v3.firstNewTokenId(), cutoff);
        uint256 price = v3.yearPriceWei();
        vm.prank(friend);
        v3.mint{value: price}(_profile(friend), 1);
    }

    /// @dev Prices are reviewed every quarter with the same script.
    function testForkAPriceReviewKeepsThePriceLock() public {
        if (!_citizenReady()) return;
        _openV3();
        _lockPrice();
        PrintCheckoutV3SafeBatch script = new PrintCheckoutV3SafeBatch();
        script.build(_usdNow() * 3 / 2);
        _runCalls(script);
        uint256 price = v3.yearPriceWei();
        assertEq(price, script.yearWei());
        assertGe(CITIZEN.getRenewalPrice(buyer, YEAR), price);
        vm.prank(buyer);
        uint256 id = v3.mint{value: price}(_profile(buyer), 1);
        vm.prank(buyer);
        vm.expectRevert();
        CITIZEN.renewSubscription{value: price - 1e12}(id, YEAR);
    }

    /// @dev Cancelling does not bring the old price back, and the token cannot
    ///      be moved to another wallet to get it again.
    function testForkTheOldPriceCannotBeUsedTwice() public {
        if (!_citizenReady()) return;
        _openV3();
        (uint256 id, address owner) = _existing(false);
        (,, uint256 total) = v3.quote(owner, YEAR);
        vm.deal(owner, 10 ether);
        vm.startPrank(owner);
        v3.renew{value: total}(id, YEAR, 1, address(0));
        CITIZEN.cancelSubscription(id);
        vm.expectRevert(
            abi.encodeWithSelector(CitizenCheckoutV3.PaymentTooLow.selector, v3.yearPriceWei(), total)
        );
        v3.renew{value: total}(id, YEAR, 1, address(0));
        vm.expectRevert("You may not transfer your token!");
        CITIZEN.transferFrom(owner, friend, id);
        vm.stopPrank();
    }

    /// @dev At a high ETH price the treasury part of a referred $99 is less than
    ///      the NFT contract's own price, and the batch has to lower that too.
    function testForkCitizenBatchAtAHighEthPrice() public {
        if (!_citizenReady()) return;
        uint256 oldPrice = CITIZEN.getRenewalPrice(buyer, YEAR);
        PrintCheckoutV3SafeBatch script = new PrintCheckoutV3SafeBatch();
        script.build(3500e8);
        v3 = CitizenCheckoutV3(payable(script.checkout()));
        _runCalls(script);
        assertEq(v3.oldTreasuryWei(), oldPrice);
        assertLt(CITIZEN.getRenewalPrice(buyer, YEAR), oldPrice);
        (, referrer) = _existing(false);
        uint256 price = v3.yearPriceWei();
        vm.prank(buyer);
        v3.mint{value: price}(_profile(buyer), 1, referrer);
        assertGt(v3.referralEarnings(referrer), 0);
        // The old price is now the higher one, so nobody is charged it.
        (,, uint256 total) = v3.quote(referrer, YEAR);
        assertEq(total, price);
    }

    function testForkPriceLock() public {
        if (!_citizenReady()) return;
        _openV3();
        uint256 cheap = CITIZEN.getRenewalPrice(buyer, YEAR);
        _lockPrice();

        (uint256 id, address owner) = _existing(false);
        vm.prank(buyer);
        vm.expectRevert();
        CITIZEN.renewSubscription{value: cheap}(id, YEAR);

        (,, uint256 total) = v3.quote(owner, YEAR);
        assertEq(total, cheap * 4 / 3);
        Before memory b = _before(owner);
        vm.prank(buyer);
        v3.renew{value: total}(id, YEAR, 1, address(0));
        _split("Price lock on, existing Citizen", b, total);

        _serverMint(friend, true);
        referrer = owner;
        b = _before(buyer);
        uint256 price = v3.yearPriceWei();
        vm.prank(buyer);
        v3.mint{value: price}(_profile(buyer), 1, owner);
        _split("Price lock on, new Citizen with referrer", b, price);
    }

    /// @dev The one step that is not in the batch: the owner of the minter, a
    ///      single key, points it at the new adapter.
    function testForkMintFromAnotherChain() public {
        if (!_citizenReady()) return;
        _openV3();
        CrossChainMinter minter = CrossChainMinter(0x613B64AE4A5f5354bA15c9e5c988A6A32c14b6da);
        CrossChainCheckoutAdapter adapter = CrossChainCheckoutAdapter(v3Adapter);
        assertEq(address(adapter.checkout()), address(v3));
        vm.prank(minter.owner());
        minter.setCitizenAddress(address(adapter));
        address base = 0xe5709Bc44427DCEF81fF2F718DFc6A032fD23bbF;
        address traveler = makeAddr("pricing-fork-traveler");
        Before memory b = _before(traveler);
        uint256 price = v3.yearPriceWei();
        uint256 gasBefore = gasleft();
        _deliver(0x1a44076050125825900e736c501f859c50fE728c, address(minter), base, traveler, price);
        console.log(string.concat("lzReceive gas: ", vm.toString(gasBefore - gasleft())));
        _split("New Citizen from another chain", b, price);
        assertEq(CITIZEN.balanceOf(traveler), 1);
    }

    // ----- Liquidity batch -----

    function _liquidityScript() internal returns (PrintMooneyLiquiditySafeBatch script) {
        script = new PrintMooneyLiquiditySafeBatch();
        script.build(_usdNow());
    }

    /// @dev Until the batch is executed for real, the pool is too thin.
    function _poolIsThin(PrintCheckoutV3SafeBatch citizen) internal returns (bool) {
        return citizen.impactBps(citizen.mooneyWei()) > citizen.MAX_IMPACT_BPS();
    }

    function _buyMooney(uint256 ethIn) internal {
        vm.prank(buyer);
        ROUTER.exactInputSingle{value: ethIn}(IRouter02.Params(WETH, address(MOONEY), 10000, buyer, ethIn, 0, 0));
    }

    function _sellMooney(uint256 mooneyIn) internal {
        deal(address(MOONEY), friend, mooneyIn);
        vm.startPrank(friend);
        MOONEY.approve(address(ROUTER), mooneyIn);
        ROUTER.exactInputSingle(IRouter02.Params(address(MOONEY), WETH, 10000, friend, mooneyIn, 0, 0));
        vm.stopPrank();
    }

    function testForkLiquidityBatchMakesThePoolDeepEnough() public {
        if (!_citizenReady()) return;
        PrintCheckoutV3SafeBatch citizen = new PrintCheckoutV3SafeBatch();
        citizen.build(_usdNow());
        if (!_poolIsThin(citizen)) return;
        uint256 before = citizen.impactBps(citizen.mooneyWei());
        vm.expectRevert(bytes("the MOONEY pool is too thin: execute the PrintMooneyLiquiditySafeBatch file first"));
        citizen.checkPool();

        PrintMooneyLiquiditySafeBatch script = _liquidityScript();
        uint256 eth = TREASURY.balance;
        uint256 mooney = MOONEY.balanceOf(TREASURY);
        uint256 owned = POSITIONS.balanceOf(TREASURY);
        _runCalls(script);
        citizen.checkPool();
        console.log(
            string.concat(
                _usd(citizen.mooneyWei()), " of MOONEY moves the price by ", vm.toString(before), " bps before and ",
                vm.toString(citizen.impactBps(citizen.mooneyWei())), " bps after"
            )
        );

        // Nearly all of both went in, nothing stays approved, and the Safe owns it.
        uint256 ethIn = eth - TREASURY.balance;
        uint256 mooneyIn = mooney - MOONEY.balanceOf(TREASURY);
        assertApproxEqRel(ethIn, script.ethAmount(), 0.005e18);
        assertApproxEqRel(mooneyIn, script.mooneyAmount(), 0.005e18);
        assertEq(IERC20Like(address(MOONEY)).allowance(TREASURY, address(POSITIONS)), 0);
        assertEq(address(POSITIONS).balance, 0);
        assertEq(POSITIONS.balanceOf(TREASURY), owned + 1);

        // And it can take all of it out again.
        uint256 id = POSITIONS.tokenOfOwnerByIndex(TREASURY, owned);
        (,,,,,,, uint128 liquidity,,,,) = POSITIONS.positions(id);
        vm.startPrank(TREASURY);
        POSITIONS.decreaseLiquidity(IPositions.DecreaseParams(id, liquidity, 0, 0, block.timestamp));
        (uint256 mooneyOut, uint256 ethOut) =
            POSITIONS.collect(IPositions.CollectParams(id, TREASURY, type(uint128).max, type(uint128).max));
        vm.stopPrank();
        assertApproxEqAbs(mooneyOut, mooneyIn, 2);
        assertApproxEqAbs(ethOut, ethIn, 2);
    }

    /// @dev Between making the file and the fifth signature the price moves, or
    ///      someone moves it on purpose. Small moves pass, large ones revert.
    function testForkLiquidityBatchAcceptsOnlyPricesNearTheFile() public {
        if (!_citizenReady()) return;
        PrintCheckoutV3SafeBatch citizen = new PrintCheckoutV3SafeBatch();
        citizen.build(_usdNow());
        if (!_poolIsThin(citizen)) return;
        PrintMooneyLiquiditySafeBatch script = _liquidityScript();
        uint256 price = citizen.mooneyPriceWad();
        uint256 snapshot = vm.snapshot();
        // ETH into the pool, or MOONEY, and whether the batch should then work.
        uint256[2][4] memory moves =
            [[uint256(0.0035 ether), 0], [uint256(0.012 ether), 0], [uint256(0), 13_000 ether], [uint256(0), 200_000 ether]];
        for (uint256 i = 0; i < 4; i++) {
            if (moves[i][0] > 0) _buyMooney(moves[i][0]);
            else _sellMooney(moves[i][1]);
            uint256 moved = citizen.mooneyPriceWad() * 1000 / price;
            bool near = moved > 900 && moved < 1100;
            console.log(string.concat("Price at ", vm.toString(moved), " thousandths: ", near ? "accepted" : "refused"));
            assertEq(near, i % 2 == 0, "pick other amounts");
            if (!near) vm.expectRevert(bytes("GS013"));
            this.runCalls(script);
            vm.revertTo(snapshot);
            snapshot = vm.snapshot();
        }
        vm.warp(block.timestamp + 15 days);
        vm.expectRevert(bytes("GS013"));
        this.runCalls(script);
    }

    // ----- Known limits: what these tests show is true, and the signers should know it -----

    /// @dev What $25 of MOONEY is worth to five Citizens in a row, in the pool as
    ///      it is now and after the liquidity batch.
    function testForkWhatTheMooneyIsWorth() public {
        if (!_citizenReady()) return;
        PrintCheckoutV3SafeBatch citizen = new PrintCheckoutV3SafeBatch();
        citizen.build(_usdNow());
        bool thin = _poolIsThin(citizen);
        _openV3();
        uint256 snapshot = vm.snapshot();
        uint256 last = _fiveInARow("Today: ");
        if (!thin) return;
        assertLt(last, v3.mooneyWei() / 2);
        vm.revertTo(snapshot);
        _runCalls(_liquidityScript());
        // 1% is the pool's own fee. The fifth also pays for the four before.
        assertGt(_fiveInARow("With the liquidity: "), v3.mooneyWei() * 93 / 100);
    }

    function _fiveInARow(string memory what) internal returns (uint256 worth) {
        (uint160 start,,,,,,) = IPool(0x0ec73F74cF191501BEB9Ed9FA5cd733651854938).slot0();
        uint256 price = v3.yearPriceWei();
        for (uint256 i = 1; i <= 5; i++) {
            address who = makeAddr(string.concat("pricing-fork-mooney-", vm.toString(i)));
            vm.deal(who, price);
            vm.prank(who);
            v3.mint{value: price}(_profile(who), 1);
            worth = _mooneyOf(who) * start / (1 << 96) * start / (1 << 96);
            assertLt(worth, v3.mooneyWei());
            console.log(
                string.concat(what, "Citizen ", vm.toString(i), ", ", _usd(v3.mooneyWei()), " bought MOONEY worth ", _usd(worth))
            );
        }
    }

    /// @dev A second wallet that once had a free month is a valid referrer.
    function testForkOnesOwnLapsedTrialWalletIsPaidAsReferrer() public {
        if (!_citizenReady()) return;
        _openV3();
        _serverMint(friend, true);
        vm.warp(block.timestamp + 60 days);
        uint256 price = v3.yearPriceWei();
        uint256 before = friend.balance;
        vm.prank(buyer);
        v3.mint{value: price}(_profile(buyer), 1, friend);
        assertEq(friend.balance - before, v3.referralWei());
    }

    /// @dev The server pays the NFT contract's price for an invite, and the
    ///      price lock raises that price.
    function testForkAHalfPriceInviteCostsMoreUnderThePriceLock() public {
        if (!_citizenReady()) return;
        _openV3();
        uint256 paid = v3.yearPriceWei() / 2;
        uint256 stake = paid / 4; // ui/pages/api/mission/freeMint.ts
        uint256 open = CITIZEN.getRenewalPrice(buyer, YEAR) + stake;
        _lockPrice();
        uint256 locked = CITIZEN.getRenewalPrice(buyer, YEAR) + stake;
        assertGt(locked, paid * 2);
        console.log(string.concat("The person pays ", _usd(paid), ", the server ", _usd(open), " before the lock and ", _usd(locked), " after"));
    }

    /// @dev Anyone may execute a verified message without its ETH. That fails,
    ///      and the traveler's own payment still works afterwards.
    function testForkAStrangerCannotUseUpAMintFromAnotherChain() public {
        if (!_citizenReady()) return;
        _openV3();
        CrossChainMinter minter = CrossChainMinter(0x613B64AE4A5f5354bA15c9e5c988A6A32c14b6da);
        vm.prank(minter.owner());
        minter.setCitizenAddress(v3Adapter);
        ILzEndpoint endpoint = ILzEndpoint(0x1a44076050125825900e736c501f859c50fE728c);
        bytes32 source = minter.peers(BASE_EID);
        Origin memory origin = Origin(BASE_EID, source, endpoint.inboundNonce(address(minter), BASE_EID, source) + 1);
        address traveler = makeAddr("pricing-fork-used-up");
        bytes32 guid = keccak256("pricing-fork-guid");
        (address lib,) = endpoint.getReceiveLibrary(address(minter), BASE_EID);
        vm.prank(lib);
        endpoint.verify(origin, address(minter), keccak256(abi.encodePacked(guid, _payload(traveler))));

        uint256 price = v3.yearPriceWei();
        vm.prank(friend);
        vm.expectRevert(abi.encodeWithSelector(CrossChainCheckoutAdapter.PaymentMissing.selector, price, 0));
        endpoint.lzReceive(origin, address(minter), guid, _payload(traveler), "");
        vm.prank(buyer);
        endpoint.lzReceive{value: price}(origin, address(minter), guid, _payload(traveler), "");
        assertEq(CITIZEN.balanceOf(traveler), 1);
    }

    // ----- The files -----

    /// @dev Only the amount may differ from what the script builds today. There
    ///      is no Citizen file: its script makes one once the pool is deep enough.
    function testForkTheTeamFileMatchesItsScript() public {
        if (!_teamReady()) return;
        PrintTeamPricingSafeBatch team = new PrintTeamPricingSafeBatch();
        team.build(1600e8);
        _compare(TEAM_FILE, team);
    }

    /// @dev The coverage build compiles other bytecode, which has another address.
    function testForkTheSiteHasTheAddressOfV3() public {
        if (!_citizenReady() || vm.isContext(VmSafe.ForgeContext.Coverage)) return;
        PrintCheckoutV3SafeBatch citizen = new PrintCheckoutV3SafeBatch();
        vm.expectRevert(bytes("put the new CitizenCheckoutV3 address in ui/const/config.ts and deploy the site first"));
        citizen.checkSite(makeAddr("another-v3"));
        citizen.build(_usdNow());
        citizen.checkSite(citizen.checkout());
    }

    function _compare(string memory file, SafeBatchScript script) internal view {
        string memory json = vm.readFile(file);
        SafeBatchScript.Call[] memory calls = script.batch();
        for (uint256 i = 0; i < calls.length; i++) {
            assertEq(vm.parseJsonAddress(json, string.concat(_tx(i), ".to")), calls[i].to);
            bytes memory data = vm.parseJsonBytes(json, string.concat(_tx(i), ".data"));
            bytes4 selector = bytes4(data);
            assertEq(selector, bytes4(calls[i].data));
            if (selector == ITeamLive.setPricePerSecond.selector) continue;
            assertEq(data, calls[i].data);
        }
        assertFalse(vm.keyExistsJson(json, _tx(calls.length)));
    }
}
