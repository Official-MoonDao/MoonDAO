// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {CitizenCheckoutV2} from "../src/CitizenCheckoutV2.sol";
import {CitizenCheckoutV3, IMoonDAOCitizen} from "../src/CitizenCheckoutV3.sol";
import {CrossChainCheckoutAdapter} from "../src/CrossChainCheckoutAdapter.sol";
import {CrossChainMinter} from "../src/CrossChainMinter.sol";
import {Origin} from "@layerzerolabs/oapp-evm/contracts/oapp/OApp.sol";
import {TeamDiscountList} from "../src/TeamDiscountList.sol";
import {LzDelivery} from "./CrossChainCheckoutAdapter.t.sol";
import {SafeBatchScript} from "../script/SafeBatchScript.sol";
import {PrintTeamPricingSafeBatch} from "../script/PrintTeamPricingSafeBatch.s.sol";
import {PrintCheckoutV3SafeBatch} from "../script/PrintCheckoutV3SafeBatch.s.sol";
import {PrintCitizenPriceLockSafeBatch} from "../script/PrintCitizenPriceLockSafeBatch.s.sol";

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
}

interface IPool {
    function slot0() external view returns (uint160, int24, uint16, uint16, uint16, uint8, bool);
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

/// @notice Runs the committed pricing batches through the live Admin Safe with
///         two of its owners, then buys everything they change the price of.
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
    ISafe constant LIST_OPERATOR = ISafe(0xB39d2874908F64dB33adde8b4739a9bFe83F9cFC);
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
    string constant CITIZEN_FILE = "script/safe-tx-checkout-v3-batch.json";

    CitizenCheckoutV3 v3;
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
        return _onArbitrum() && TEAM.discount() == 0;
    }

    function _citizenReady() internal view returns (bool) {
        if (!_onArbitrum()) return false;
        address predicted = _checkoutIn(CITIZEN_FILE);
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
        _exec(ADMIN, MULTI_SEND, abi.encodeWithSignature("multiSend(bytes)", packed), 1);
    }

    function _pack(address to, bytes memory data) internal pure returns (bytes memory) {
        return abi.encodePacked(uint8(0), to, uint256(0), data.length, data);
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
            packed = abi.encodePacked(packed, _pack(calls[i].to, calls[i].data));
        }
        _multiSend(packed);
    }

    function _tx(uint256 i) internal pure returns (string memory) {
        return string.concat(".transactions[", vm.toString(i), "]");
    }

    /// @dev The checkout in the Citizen file: where `setPaymentToken` is sent.
    function _checkoutIn(string memory file) internal view returns (address target) {
        string memory json = vm.readFile(file);
        for (uint256 i = 0; vm.keyExistsJson(json, _tx(i)); i++) {
            bytes memory data = vm.parseJsonBytes(json, string.concat(_tx(i), ".data"));
            if (bytes4(data) == CitizenCheckoutV3.setPaymentToken.selector) {
                return vm.parseJsonAddress(json, string.concat(_tx(i), ".to"));
            }
        }
        revert("no checkout in the file");
    }

    function _openV3() internal {
        v3 = CitizenCheckoutV3(payable(_checkoutIn(CITIZEN_FILE)));
        _runFile(CITIZEN_FILE);
    }

    // ----- Measuring -----

    struct Before {
        uint256 treasury;
        uint256 referrer;
        uint256 mooney;
        address citizen;
    }

    function _before(address citizen) internal view returns (Before memory) {
        return Before(TREASURY.balance, referrer.balance, MOONEY.balanceOf(citizen), citizen);
    }

    /// @dev Prints and checks one Citizen payment of `total` wei.
    function _split(string memory what, Before memory b, uint256 total) internal view {
        uint256 toTreasury = TREASURY.balance - b.treasury;
        uint256 toReferrer = referrer.balance - b.referrer;
        uint256 toMooney = total - toTreasury - toReferrer;
        assertEq(address(v3).balance, 0, "ETH left in the checkout");
        if (total > 0) assertGt(MOONEY.balanceOf(b.citizen), b.mooney, "no MOONEY");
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
        TeamDiscountList list = TeamDiscountList(_listInFile());
        address listAddress = address(list);
        assertEq(list.owner(), address(LIST_OPERATOR));

        uint256 full = TEAM.getRenewalPrice(buyer, YEAR);

        // Wallets on the old list, among them owners of the Admin Safe, pay in full.
        address[] memory owners = ADMIN.getOwners();
        uint256 listedBefore;
        for (uint256 i = 0; i < owners.length; i++) {
            if (OLD_TEAM_LIST.isWhitelisted(owners[i])) listedBefore++;
            assertEq(TEAM.getRenewalPrice(owners[i], YEAR), full);
        }
        assertGt(listedBefore, 0);

        uint256 t = TREASURY.balance;
        uint256 team = _createTeam(buyer, full);
        console.log("New Team: paid", _usd(full), "treasury", _usd(TREASURY.balance - t));
        assertEq(TREASURY.balance - t, full);
        vm.prank(buyer);
        TEAM.renewSubscription{value: full}(buyer, team, YEAR);
        console.log("Team renewal: paid", _usd(full), "treasury", _usd(TREASURY.balance - t - full));
        assertEq(TEAM.expiresAt(team), block.timestamp + 2 * YEAR);

        // One owner of the operations Safe adds a nonprofit.
        assertEq(LIST_OPERATOR.getThreshold(), 1);
        _exec(LIST_OPERATOR, listAddress, abi.encodeCall(TeamDiscountList.addNonprofit, (friend)), 0);
        uint256 low = TEAM.getRenewalPrice(friend, YEAR);
        assertEq(low, full * 399 / 1000);
        t = TREASURY.balance;
        uint256 nonprofit = _createTeam(friend, low);
        vm.prank(friend);
        TEAM.renewSubscription{value: low}(friend, nonprofit, YEAR);
        console.log("Nonprofit Team, then renewal: paid twice", _usd(low), "treasury", _usd(TREASURY.balance - t));
        assertEq(TREASURY.balance - t, 2 * low);

        // The entry ends by itself, and the wallet pays the standard price again.
        vm.warp(block.timestamp + 30 days);
        assertEq(TEAM.getRenewalPrice(friend, YEAR), full);
        vm.prank(friend);
        vm.expectRevert();
        TEAM.renewSubscription{value: low}(friend, nonprofit, YEAR);

        // Undo.
        _multiSend(
            abi.encodePacked(
                _pack(address(TEAM), abi.encodeCall(ITeamLive.setDiscount, (0))),
                _pack(address(TEAM), abi.encodeCall(ITeamLive.setPricePerSecond, (11415525114)))
            )
        );
        assertEq(TEAM.getRenewalPrice(buyer, YEAR), 11415525114 * uint256(YEAR));
    }

    /// @dev The new list, from the `setDiscountList` call in the file.
    function _listInFile() internal view returns (address list) {
        string memory json = vm.readFile(TEAM_FILE);
        for (uint256 i = 0; vm.keyExistsJson(json, _tx(i)); i++) {
            bytes memory data = vm.parseJsonBytes(json, string.concat(_tx(i), ".data"));
            if (bytes4(data) != bytes4(keccak256("setDiscountList(address)"))) continue;
            assembly {
                list := mload(add(data, 36))
            }
        }
        assertTrue(list != address(0), "no list in the file");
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

        // MOONEY reached wallets that have never opened a lock: it is not staked.
        (int128 locked,) = v3.ve().locked(buyer);
        assertEq(locked, 0);
        assertGt(MOONEY.balanceOf(buyer), 0);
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

    /// @dev Not from the file, so that a later run of the script finds the same
    ///      address whatever the compiler settings are.
    function _openV3FromTheScript() internal {
        PrintCheckoutV3SafeBatch script = new PrintCheckoutV3SafeBatch();
        script.build(_usdNow());
        v3 = CitizenCheckoutV3(payable(script.checkout()));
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
        _openV3FromTheScript();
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
        _openV3FromTheScript();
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
        CrossChainCheckoutAdapter adapter = CrossChainCheckoutAdapter(_adapterInFile());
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

    function _adapterInFile() internal view returns (address) {
        string memory json = vm.readFile(CITIZEN_FILE);
        bytes memory data = vm.parseJsonBytes(json, string.concat(_tx(2), ".data"));
        bytes memory init = new bytes(data.length - 32);
        for (uint256 i = 0; i < init.length; i++) {
            init[i] = data[i + 32];
        }
        return vm.computeCreate2Address(bytes32(data), keccak256(init), 0x4e59b44847b379578588920cA78FbF26c0B4956C);
    }

    // ----- Known limits: what these tests show is true, and the signers should know it -----

    /// @dev MoonDAOTeam prices a renewal by the address the caller types in, so
    ///      one listed nonprofit gives every Team its price.
    function testForkAnyoneCanNameAListedWalletForTheNonprofitPrice() public {
        if (!_teamReady()) return;
        _runFile(TEAM_FILE);
        _exec(LIST_OPERATOR, _listInFile(), abi.encodeCall(TeamDiscountList.addNonprofit, (friend)), 0);
        uint256 full = TEAM.getRenewalPrice(buyer, YEAR);
        uint256 low = TEAM.getRenewalPrice(friend, YEAR);
        uint256 from = TEAM.expiresAt(1);
        if (from < block.timestamp) from = block.timestamp;
        vm.prank(buyer);
        TEAM.renewSubscription{value: low}(friend, 1, YEAR);
        assertEq(TEAM.expiresAt(1), from + YEAR);
        console.log("A Team that is not listed renewed for", _usd(low), "instead of", _usd(full));
    }

    /// @dev The same file without its last call, `setDiscount`.
    function testForkTheTeamBatchWithoutTheDiscountChargesEveryoneTheSame() public {
        if (!_teamReady()) return;
        string memory json = vm.readFile(TEAM_FILE);
        bytes memory packed;
        uint256 left;
        for (uint256 i = 0; vm.keyExistsJson(json, _tx(i)); i++) {
            bytes memory data = vm.parseJsonBytes(json, string.concat(_tx(i), ".data"));
            if (bytes4(data) == ITeamLive.setDiscount.selector) {
                left++;
                continue;
            }
            packed = abi.encodePacked(packed, _pack(vm.parseJsonAddress(json, string.concat(_tx(i), ".to")), data));
        }
        assertEq(left, 1);
        _multiSend(packed);
        _exec(LIST_OPERATOR, _listInFile(), abi.encodeCall(TeamDiscountList.addNonprofit, (friend)), 0);
        uint256 full = TEAM.getRenewalPrice(buyer, YEAR);
        assertEq(TEAM.getRenewalPrice(friend, YEAR), full);
        vm.prank(buyer);
        vm.expectRevert();
        TEAM.renewSubscription{value: full * 399 / 1000}(friend, 1, YEAR);
    }

    /// @dev The Arbitrum pool is small, so a Citizen gets less MOONEY than the
    ///      amount spent on it. This prints how much less.
    function testForkWhatTheMooneyIsWorth() public {
        if (!_citizenReady()) return;
        _openV3();
        (uint160 start,,,,,,) = IPool(0x0ec73F74cF191501BEB9Ed9FA5cd733651854938).slot0();
        uint256 price = v3.yearPriceWei();
        for (uint256 i = 1; i <= 5; i++) {
            address who = makeAddr(string.concat("pricing-fork-mooney-", vm.toString(i)));
            vm.deal(who, price);
            vm.prank(who);
            v3.mint{value: price}(_profile(who), 1);
            uint256 worth = MOONEY.balanceOf(who) * start / (1 << 96) * start / (1 << 96);
            assertLt(worth, v3.mooneyWei());
            console.log(string.concat("Citizen ", vm.toString(i), " in a row: ", _usd(v3.mooneyWei()), " bought MOONEY worth ", _usd(worth)));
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

    /// @dev Why the minter should not be pointed at the adapter yet. Anyone may
    ///      execute a verified message without its ETH. That uses it up, and the
    ///      traveler gets nothing.
    function testForkAStrangerCanUseUpAMintFromAnotherChain() public {
        if (!_citizenReady()) return;
        _openV3();
        CrossChainMinter minter = CrossChainMinter(0x613B64AE4A5f5354bA15c9e5c988A6A32c14b6da);
        vm.prank(minter.owner());
        minter.setCitizenAddress(_adapterInFile());
        ILzEndpoint endpoint = ILzEndpoint(0x1a44076050125825900e736c501f859c50fE728c);
        bytes32 source = minter.peers(BASE_EID);
        Origin memory origin = Origin(BASE_EID, source, endpoint.inboundNonce(address(minter), BASE_EID, source) + 1);
        address traveler = makeAddr("pricing-fork-used-up");
        bytes32 guid = keccak256("pricing-fork-guid");
        (address lib,) = endpoint.getReceiveLibrary(address(minter), BASE_EID);
        vm.prank(lib);
        endpoint.verify(origin, address(minter), keccak256(abi.encodePacked(guid, _payload(traveler))));

        vm.prank(friend);
        endpoint.lzReceive(origin, address(minter), guid, _payload(traveler), "");
        uint256 price = v3.yearPriceWei();
        vm.prank(buyer);
        vm.expectRevert();
        endpoint.lzReceive{value: price}(origin, address(minter), guid, _payload(traveler), "");
        assertEq(CITIZEN.balanceOf(traveler), 0);
    }

    // ----- The files -----

    /// @dev Only the amounts may differ from what the scripts build today. The
    ///      coverage build compiles other bytecode, so it cannot compare.
    function testForkFilesMatchTheScripts() public {
        if (!_teamReady() || !_citizenReady()) return;
        PrintTeamPricingSafeBatch team = new PrintTeamPricingSafeBatch();
        team.build(1600e8);
        PrintCheckoutV3SafeBatch citizen = new PrintCheckoutV3SafeBatch();
        citizen.build(1600e8);
        if (citizen.checkout() != _checkoutIn(CITIZEN_FILE)) {
            console.log("Other compiler settings: skipped");
            return;
        }
        _compare(TEAM_FILE, team);
        _compare(CITIZEN_FILE, citizen);
    }

    function _compare(string memory file, SafeBatchScript script) internal view {
        string memory json = vm.readFile(file);
        SafeBatchScript.Call[] memory calls = script.batch();
        for (uint256 i = 0; i < calls.length; i++) {
            assertEq(vm.parseJsonAddress(json, string.concat(_tx(i), ".to")), calls[i].to);
            bytes memory data = vm.parseJsonBytes(json, string.concat(_tx(i), ".data"));
            bytes4 selector = bytes4(data);
            assertEq(selector, bytes4(calls[i].data));
            if (selector == ITeamLive.setPricePerSecond.selector || selector == CitizenCheckoutV3.setAmounts.selector) {
                continue;
            }
            assertEq(data, calls[i].data);
        }
        assertFalse(vm.keyExistsJson(json, _tx(calls.length)));
    }
}
