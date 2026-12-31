// SPDX-License-Identifier: MIT

pragma solidity ^0.8.20;

import {Vesting} from "../src/Vesting.sol";
import {PoolDeployer} from "../src/PoolDeployer.sol";
import "@nana-core-v5/interfaces/IJBRulesetApprovalHook.sol";
import {JBRuleset} from "@nana-core-v5/structs/JBRuleset.sol";
import {IWETH9} from "v4-periphery/src/interfaces/external/IWETH9.sol";
import {WETH} from "solmate/src/tokens/WETH.sol";
import {IJBRulesets} from "@nana-core-v5/interfaces/IJBRulesets.sol";
import {IJBMultiTerminal} from "@nana-core-v5/interfaces/IJBMultiTerminal.sol";
import {IJBDirectory} from "@nana-core-v5/interfaces/IJBDirectory.sol";
import {MoonDAOTeam} from "../src/ERC5643.sol";
import {GnosisSafeProxyFactory} from "../src/GnosisSafeProxyFactory.sol";
import {MissionCreator} from "../src/MissionCreator.sol";
import {MissionTable} from "../src/tables/MissionTable.sol";
import {MoonDaoTeamTableland} from "../src/tables/MoonDaoTeamTableland.sol";
import {MoonDAOTeamCreator} from "../src/MoonDAOTeamCreator.sol";
import {LaunchPadPayHook} from "../src/LaunchPadPayHook.sol";
import {TreasuryFeeMath} from "./TreasuryFeeMath.sol";
import {LaunchPadApprovalHook} from "../src/LaunchPadApprovalHook.sol";
import {PassthroughModule} from "../src/PassthroughModule.sol";
import {IHats} from "@hats/Interfaces/IHats.sol";
import {Hats} from "@hats/Hats.sol";
import {HatsModuleFactory} from "@hats-module/HatsModuleFactory.sol";
import {deployModuleFactory} from "@hats-module/utils/DeployFunctions.sol";
import {Whitelist} from "../src/Whitelist.sol";
import {IJBTerminal} from "@nana-core-v5/interfaces/IJBTerminal.sol";
import {IJBTokens} from "@nana-core-v5/interfaces/IJBTokens.sol";
import {JBConstants} from "@nana-core-v5/libraries/JBConstants.sol";
import {IJBController} from "@nana-core-v5/interfaces/IJBController.sol";
import {IJBTerminalStore} from "@nana-core-v5/interfaces/IJBTerminalStore.sol";
import {StateLibrary} from "v4-core/src/libraries/StateLibrary.sol";
import {IHooks} from "v4-core/src/interfaces/IHooks.sol";
import {PoolKey} from "v4-core/src/types/PoolKey.sol";
import {CurrencyLibrary, Currency} from "v4-core/src/types/Currency.sol";
import "base/Config.sol";

contract MissionTest is Test, Config {

    address zero = address(0);
    address user1 = address(0x100); // Use non-precompile address
    address teamAddress = address(0x200);
    address user2 = address(0x300);
    address TREASURY = address(0x400);
    IWETH9 public _WETH9 = IWETH9(address(new WETH()));

    bytes32 internal constant SALT = bytes32(abi.encode(0x4a75));

    MoonDAOTeam moonDAOTeam;
    MoonDAOTeamCreator moonDAOTeamCreator;
    MoonDaoTeamTableland moonDAOTeamTable;

    MissionCreator missionCreator;
    MissionTable missionTable;
    IJBDirectory jbDirectory;
    IJBTerminalStore jbTerminalStore;
    IJBRulesets jbRulesets;
    IJBTokens jbTokens;
    IJBController jbController;


    function setUp() public {
        vm.deal(user1, 100 ether);
        vm.deal(user2, 100 ether);

        vm.startPrank(user1);

        Hats hatsBase = new Hats("", "");
        IHats hats = IHats(address(hatsBase));
        HatsModuleFactory hatsFactory = deployModuleFactory(hats, SALT, "");
        PassthroughModule passthrough = new PassthroughModule("");
        address gnosisSafeSingleton = address(0x3E5c63644E683549055b9Be8653de26E0B4CD36E); // Gnosis Safe singleton on Sepolia
        GnosisSafeProxyFactory proxyFactory = new GnosisSafeProxyFactory();

        Whitelist teamWhitelist = new Whitelist();
        Whitelist teamDiscountList = new Whitelist();

        moonDAOTeamTable = new MoonDaoTeamTableland("MoonDaoTeamTable");
        moonDAOTeam = new MoonDAOTeam("erc5369", "ERC5643", TREASURY, address(hatsBase), address(teamDiscountList));
        address[] memory authorizedSigners = new address[](0);
        moonDAOTeamCreator = new MoonDAOTeamCreator(address(hatsBase), address(hatsFactory), address(passthrough), address(moonDAOTeam), gnosisSafeSingleton, address(proxyFactory), address(moonDAOTeamTable), address(teamWhitelist), authorizedSigners);
        jbDirectory = IJBDirectory(JB_V5_DIRECTORY);


        uint256 topHatId = hats.mintTopHat(user1, "", "");
        uint256 moonDAOTeamAdminHatId = hats.createHat(topHatId, "", 1, TREASURY, TREASURY, true, "");

        moonDAOTeamCreator.setOpenAccess(true);
        moonDAOTeamTable.setMoonDaoTeam(address(moonDAOTeam));
        moonDAOTeamCreator.setMoonDaoTeamAdminHatId(moonDAOTeamAdminHatId);
        moonDAOTeam.setMoonDaoCreator(address(moonDAOTeamCreator));
        hats.mintHat(moonDAOTeamAdminHatId, address(moonDAOTeamCreator));
        jbRulesets = IJBRulesets(JB_V5_RULESETS);
        jbTerminalStore = IJBTerminalStore(JB_V5_TERMINAL_STORE);
        jbTokens = IJBTokens(JB_V5_TOKENS);
        jbController = IJBController(JB_V5_CONTROLLER);

        missionCreator = new MissionCreator(JB_V5_CONTROLLER, JB_V5_MULTI_TERMINAL, JB_V5_PROJECTS, JB_V5_TERMINAL_STORE, JB_V5_RULESETS, address(moonDAOTeam), zero, TREASURY, FEE_HOOK_ADDRESSES[block.chainid], POSITION_MANAGERS[block.chainid]);
        missionTable = new MissionTable("TestMissionTable", address(missionCreator));
        missionCreator.setMissionTable(address(missionTable));

        vm.stopPrank();
    }

    function _createTeam() internal {
        vm.startPrank(user1);
        
        MoonDAOTeamCreator.HatURIs memory hatURIs = MoonDAOTeamCreator.HatURIs({
            adminHatURI: "",
            managerHatURI: "",
            memberHatURI: ""
        });
        
        MoonDAOTeamCreator.TeamMetadata memory metadata = MoonDAOTeamCreator.TeamMetadata({
            name: "name",
            bio: "bio",
            image: "image",
            twitter: "twitter",
            communications: "communications",
            website: "website",
            _view: "view",
            formId: "formId"
        });
        
        moonDAOTeamCreator.createMoonDAOTeam{value: 0.555 ether}(hatURIs, metadata, new address[](0));
        vm.stopPrank();
    }

    function _createMission(uint256 goal, bool token) internal returns (uint256) {
        uint256 missionId = missionCreator.createMission(
           0,
           teamAddress,
           "",
           goal,
           block.timestamp + 28 days,
           28 days,
           token,
           "TEST TOKEN",
           "TEST",
           "This is a test project"
        );
        return missionId;
    }

    function _createMission() internal returns (uint256) {
        vm.startPrank(user1);
        _createMission(10_000_000_000_000_000_000, true);
        vm.stopPrank();
    }

    function _kept(uint256 gross) internal pure returns (uint256) {
        return TreasuryFeeMath.kept(gross);
    }

    function _contributorTokens(uint256 gross) internal pure returns (uint256) {
        return _kept(gross) * 1_000;
    }

    function _grossToMeet(uint256 netGoal) internal pure returns (uint256) {
        return TreasuryFeeMath.grossToKeep(netGoal);
    }

    function _createTeamAndMission() internal returns (uint256) {
        _createTeam();
        return _createMission();
    }

    function testCreate() public {
        uint256 missionId = _createTeamAndMission();
        vm.startPrank(user1);
        assertEq(missionCreator.stage(missionId), 1);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);

        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);
        uint256 balance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balance, 0);

        uint256 payAmount1 = 2_000_000_000_000_000_000;
        terminal.pay{value: payAmount1}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user1,
            0,
            "",
            new bytes(0)
        );
        uint256 balanceAfter1 = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balanceAfter1, _kept(payAmount1));
        uint256 tokensAfter1 = jbTokens.totalBalanceOf(user1, projectId);
        assertEq(tokensAfter1, _contributorTokens(payAmount1));
        assertEq(missionCreator.stage(missionId), 1);

        vm.stopPrank();
    }

    function testPayWithNonNative() public {
        uint256 missionId = _createTeamAndMission();
        vm.startPrank(user1);
        assertEq(missionCreator.stage(missionId), 1);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);

        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);
        uint256 balance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balance, 0);

        uint256 payAmount = 2 ether;
        _WETH9.deposit{value: payAmount}();
        _WETH9.approve(address(terminal), payAmount);
        vm.expectRevert(abi.encodeWithSignature(
            "JBMultiTerminal_TokenNotAccepted(address)",
            address(_WETH9)
        ));
        terminal.pay(
            projectId,
            address(_WETH9),
            payAmount,
            user1,
            0,
            "",
            new bytes(0)
        );
        vm.stopPrank();
    }


    function testInvalidCreator() public {
        _createTeam();
        vm.startPrank(user2);
        vm.expectRevert("must wear ManagerHat");
        uint256 missionId = _createMission(0, true);
        vm.stopPrank();
    }

    function testZeroGoal() public {
        _createTeam();
        vm.startPrank(user1);
        uint256 missionId = _createMission(0, true);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);

        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);
        uint256 balance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balance, 0);

        uint256 payAmount1 = 1_000_000_000_000_000_000;
        terminal.pay{value: payAmount1}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user1,
            0,
            "",
            new bytes(0)
        );
        uint256 balanceAfter1 = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balanceAfter1, _kept(payAmount1));
        uint256 tokensAfter1 = jbTokens.totalBalanceOf(user1, projectId);
        assertEq(tokensAfter1, _contributorTokens(payAmount1));

        vm.stopPrank();
    }

    function testReachesDeadline() public {
        uint256 missionId = _createTeamAndMission();
        vm.startPrank(user1);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);

        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);
        uint256 balance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balance, 0);

        skip(28 days);
        uint256 payAmount = 1_000_000_000_000_000_000;
        vm.expectRevert("Project funding deadline has passed and funding goal requirement has not been met.");
        terminal.pay{value: payAmount}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user1,
            0,
            "",
            new bytes(0)
        );
    }

    function testHugePayment() public {
        uint256 missionId = _createTeamAndMission();
        vm.startPrank(user1);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);

        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);
        uint256 balance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balance, 0);

        uint256 payAmount = 20_000_000_000_000_000_000;
        terminal.pay{value: payAmount}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user1,
            0,
            "",
            new bytes(0)
        );
        uint256 balanceAfter1 = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balanceAfter1, _kept(payAmount));
        uint256 tokensAfter1 = jbTokens.totalBalanceOf(user1, projectId);
        assertEq(tokensAfter1, _contributorTokens(payAmount));
        assertEq(missionCreator.stage(missionId), 2);
    }

    function testFundingTurnedOff() public {
        uint256 missionId = _createTeamAndMission();
        vm.startPrank(user1);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);
        address payhookAddress = missionCreator.missionIdToPayHook(missionId);
        LaunchPadPayHook payhook = LaunchPadPayHook(payhookAddress);


        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);
        vm.startPrank(teamAddress);
        payhook.setFundingTurnedOff(true);
        vm.stopPrank();
        JBRuleset memory ruleset;
        assertFalse(payhook.hasMintPermissionFor(projectId, ruleset, user1));

        uint256 payAmount = 1_000_000_000_000_000_000;
        vm.expectRevert("Funding has been turned off.");
        terminal.pay{value: payAmount}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user1,
            0,
            "",
            new bytes(0)
        );
    }

    function testCashout() public {
        uint256 missionId = _createTeamAndMission();
        vm.startPrank(user1);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);

        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);
        uint256 balance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balance, 0);

        uint256 payAmount = 1_000_000_000_000_000_000;
        terminal.pay{value: payAmount}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user1,
            0,
            "",
            new bytes(0)
        );
        uint256 balanceAfter1 = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balanceAfter1, _kept(payAmount));
        uint256 tokensAfter1 = jbTokens.totalBalanceOf(user1, projectId);
        assertEq(tokensAfter1, _contributorTokens(payAmount));

        uint256 user1BalanceBefore = address(user1).balance;
        skip(28 days);
        assertEq(missionCreator.stage(missionId), 3);
        uint256 cashOutAmount = IJBMultiTerminal(address(terminal)).cashOutTokensOf(
            user1,
            projectId,
            tokensAfter1,
            JBConstants.NATIVE_TOKEN,
            0,
            payable(user1),
            bytes(""));
        uint256 user1BalanceAfter = address(user1).balance;
        assertEq(user1BalanceAfter - user1BalanceBefore, _kept(payAmount));
        uint256 tokensAfter2 = jbTokens.totalBalanceOf(user1, projectId);
        assertEq(tokensAfter2, 0);
    }

    function testCashoutMultipleContributors() public {
        uint256 missionId = _createTeamAndMission();
        vm.startPrank(user1);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);

        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);
        uint256 balance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balance, 0);

        uint256 payAmount = 1_000_000_000_000_000_000;
        terminal.pay{value: payAmount}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user1,
            0,
            "",
            new bytes(0)
        );
        uint256 balanceAfter1 = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balanceAfter1, _kept(payAmount));
        uint256 user1TokensAfter = jbTokens.totalBalanceOf(user1, projectId);
        assertEq(user1TokensAfter, _contributorTokens(payAmount));
        vm.stopPrank();

        vm.prank(user2);
        terminal.pay{value: payAmount/2}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user2,
            0,
            "",
            new bytes(0)
        );
        uint256 user2TokensAfter = jbTokens.totalBalanceOf(user2, projectId);
        assertEq(user2TokensAfter, _contributorTokens(payAmount / 2));

        uint256 user1BalanceBefore = address(user1).balance;
        uint256 user2BalanceBefore = address(user2).balance;
        skip(28 days);
        assertEq(missionCreator.stage(missionId), 3);


        vm.prank(user1);
        uint256 user1CashOutAmount = IJBMultiTerminal(address(terminal)).cashOutTokensOf(
            user1,
            projectId,
            user1TokensAfter,
            JBConstants.NATIVE_TOKEN,
            0,
            payable(user1),
            bytes(""));
        uint256 user1BalanceAfter = address(user1).balance;
        assertEq(user1CashOutAmount, _kept(payAmount));
        assertEq(user1BalanceAfter - user1BalanceBefore, _kept(payAmount));
        assertEq(jbTokens.totalBalanceOf(user1, projectId), 0);
        assertEq(jbTokens.totalBalanceOf(zero, projectId), 0);

        vm.prank(user2);
        uint256 user2CashOutAmount = IJBMultiTerminal(address(terminal)).cashOutTokensOf(
            user2,
            projectId,
            user2TokensAfter,
            JBConstants.NATIVE_TOKEN,
            0,
            payable(user2),
            bytes(""));
        uint256 user2BalanceAfter = address(user2).balance;
        assertEq(user2CashOutAmount, _kept(payAmount / 2));
        assertEq(user2BalanceAfter - user2BalanceBefore, _kept(payAmount / 2));
        assertEq(jbTokens.totalBalanceOf(user2, projectId), 0);
    }


    function testCashoutEarly() public {
        uint256 missionId = _createTeamAndMission();
        vm.startPrank(user1);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);

        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);
        uint256 balance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balance, 0);

        uint256 payAmount = 1_000_000_000_000_000_000;
        terminal.pay{value: payAmount}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user1,
            0,
            "",
            new bytes(0)
        );
        uint256 balanceAfter1 = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balanceAfter1, _kept(payAmount));
        uint256 tokensAfter1 = jbTokens.totalBalanceOf(user1, projectId);
        assertEq(tokensAfter1, _contributorTokens(payAmount));

        vm.expectRevert("Project funding deadline has not passed. Refunds are disabled.");
        uint256 cashOutAmount = IJBMultiTerminal(address(terminal)).cashOutTokensOf(
            user1,
            projectId,
            tokensAfter1,
            JBConstants.NATIVE_TOKEN,
            0,
            payable(user1),
            bytes(""));
    }

    function testCashoutCashoutAfterFundingGoalMet() public {
        uint256 missionId = _createTeamAndMission();
        vm.startPrank(user1);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);

        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);
        uint256 balance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balance, 0);

        uint256 payAmount = _grossToMeet(10 ether);
        terminal.pay{value: payAmount}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user1,
            0,
            "",
            new bytes(0)
        );
        uint256 balanceAfter1 = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balanceAfter1, payAmount - TreasuryFeeMath.fee(payAmount));
        assertGe(balanceAfter1, 10 ether);
        uint256 tokensAfter1 = jbTokens.totalBalanceOf(user1, projectId);
        assertGt(tokensAfter1, 0);

        skip(28 days);
        vm.expectRevert("Project has passed funding goal requirement. Refunds are disabled.");
        uint256 cashOutAmount = IJBMultiTerminal(address(terminal)).cashOutTokensOf(
            user1,
            projectId,
            tokensAfter1,
            JBConstants.NATIVE_TOKEN,
            0,
            payable(user1),
            bytes(""));
    }

    function testVestTokens() public {
        uint256 missionId = _createTeamAndMission();
        vm.startPrank(user1);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);

        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);
        uint256 balance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balance, 0);

        // Lower payment that numbers work out nice, 500 contributor tokens, and 500 reserved tokens.
        uint256 payAmount = 500_000_000_000_000_000;
        terminal.pay{value: payAmount}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user1,
            0,
            "",
            new bytes(0)
        );
        uint256 balanceAfter1 = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balanceAfter1, _kept(payAmount));
        uint256 tokensAfter1 = jbTokens.totalBalanceOf(user1, projectId);
        assertEq(tokensAfter1, _contributorTokens(payAmount));

        // FIXME this needs to be called once the token is launched
        jbController.sendReservedTokensToSplitsOf(projectId);

        Vesting teamVesting = Vesting(missionCreator.missionIdToTeamVesting(missionId));
        Vesting moonDAOVesting = Vesting(missionCreator.missionIdToMoonDAOVesting(missionId));
        assertEq(address(teamVesting.refundWindow()), missionCreator.missionIdToPayHook(missionId));
        assertEq(address(moonDAOVesting.refundWindow()), missionCreator.missionIdToPayHook(missionId));
        assertEq(teamVesting.projectId(), projectId);
        assertEq(moonDAOVesting.projectId(), projectId);
        // Can only set token once
        vm.expectRevert("only factory");
        moonDAOVesting.setToken(address(0));
        uint256 tokensTeamVesting = jbTokens.totalBalanceOf(address(teamVesting), projectId);
        uint256 tokensMoonDAOVesting = jbTokens.totalBalanceOf(address(moonDAOVesting), projectId);
        uint256 expectedTeamTokens = _contributorTokens(payAmount) * 60 / 100;
        uint256 expectedMoonTokens = _contributorTokens(payAmount) * 35 / 100;
        assertEq(tokensTeamVesting, expectedTeamTokens);
        assertEq(tokensMoonDAOVesting, expectedMoonTokens);
        assertEq(jbTokens.totalBalanceOf(TREASURY, projectId), 0);
        assertEq(jbTokens.totalBalanceOf(teamAddress, projectId), 0);

        skip(200 days);
        if (block.chainid != SEP){ // Sepolia has a no cliff for easier testing
          assertEq(teamVesting.vestedAmount(), 0);
          assertEq(moonDAOVesting.vestedAmount(), 0);
        }
        skip(165 days);
        assertEq(teamVesting.vestedAmount(), expectedTeamTokens / 4);
        assertEq(moonDAOVesting.vestedAmount(), expectedMoonTokens / 4);

        vm.startPrank(TREASURY);
        moonDAOVesting.withdraw();
        vm.stopPrank();
        assertEq(jbTokens.totalBalanceOf(TREASURY, projectId), expectedMoonTokens / 4);

        skip(365 days);
        assertEq(teamVesting.vestedAmount(), expectedTeamTokens / 2);
        assertEq(moonDAOVesting.vestedAmount(), expectedMoonTokens / 2);

        vm.startPrank(TREASURY);
        moonDAOVesting.withdraw();
        vm.stopPrank();
        assertEq(jbTokens.totalBalanceOf(TREASURY, projectId), expectedMoonTokens / 2);

        skip(730 days);
        assertEq(teamVesting.vestedAmount(), expectedTeamTokens);
        assertEq(moonDAOVesting.vestedAmount(), expectedMoonTokens);

        vm.startPrank(teamAddress);
        vm.expectRevert("Only beneficiary can withdraw");
        moonDAOVesting.withdraw();
        vm.stopPrank();

        vm.startPrank(TREASURY);
        moonDAOVesting.withdraw();
        assertEq(jbTokens.totalBalanceOf(TREASURY, projectId), expectedMoonTokens);

        vm.expectRevert("No tokens available for withdrawal");
        moonDAOVesting.withdraw();
        vm.stopPrank();
    }

    function testPayouts() public {
        uint256 missionId = _createTeamAndMission();
        vm.startPrank(user1);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);

        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);
        uint256 balance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balance, 0);
        assertEq(missionCreator.stage(missionId), 1);

        // Pay enough to pass goal and skip to deadline
        uint256 payAmount = _grossToMeet(10 ether);
        terminal.pay{value: payAmount}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user1,
            0,
            "",
            new bytes(0)
        );
        skip(28 days);

        uint256 terminalBalance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        uint256 treasuryBalanceBefore = address(TREASURY).balance;
        uint256 teamBalanceBefore = address(teamAddress).balance;
        assertEq(missionCreator.stage(missionId), 2);
        vm.stopPrank();
        vm.prank(teamAddress);
        uint256 payoutAmount = IJBMultiTerminal(address(terminal)).sendPayoutsOf(
            projectId,
            JBConstants.NATIVE_TOKEN,
            terminalBalance,
            uint32(uint160(JBConstants.NATIVE_TOKEN)),
            0
        );
        vm.startPrank(user1);
        assertEq(missionCreator.stage(missionId), 2);
        uint256 used = jbTerminalStore.usedPayoutLimitOf(
          address(terminal),
          projectId,
          JBConstants.NATIVE_TOKEN,
          2, // second cycle
          uint32(uint160(JBConstants.NATIVE_TOKEN))
        );
        assertEq(used, payoutAmount);

        PoolDeployer poolDeployer = PoolDeployer(payable(missionCreator.missionIdToPoolDeployer(missionId)));
        vm.expectRevert("only factory");
        poolDeployer.setToken(address(0));
        poolDeployer.setHookAddress(missionCreator.feeHookAddress());

        // JB splits have 7 decimals of precision, so check up to 6 decimals
        assertApproxEqRel(address(poolDeployer).balance, terminalBalance * 5/ 100, 0.0000001e18);
        assertEq(address(TREASURY).balance - treasuryBalanceBefore, 0, "treasury already took its fee at contribution");
        assertApproxEqRel(teamAddress.balance - teamBalanceBefore, terminalBalance * 925 / 1000, 0.0000001e18);
        vm.stopPrank();

        vm.startPrank(user2);
        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", user2));
        poolDeployer.setHookAddress(address(0));
        vm.stopPrank();
    }

    /// @dev A mission whose 5% has arrived in its PoolDeployer.
    function _fundedPoolDeployer() internal returns (PoolDeployer poolDeployer) {
        uint256 missionId = _createTeamAndMission();
        vm.startPrank(user1);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);

        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);
        uint256 balance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balance, 0);

        // Pay enough to pass goal and skip to deadline
        uint256 payAmount = _grossToMeet(10 ether);
        terminal.pay{value: payAmount}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user1,
            0,
            "",
            new bytes(0)
        );
        skip(28 days);
        uint256 terminalBalance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        jbController.sendReservedTokensToSplitsOf(projectId);
        vm.stopPrank();
        vm.prank(teamAddress);
        uint256 payoutAmount = IJBMultiTerminal(address(terminal)).sendPayoutsOf(
            projectId,
            JBConstants.NATIVE_TOKEN,
            terminalBalance,
            uint32(uint160(JBConstants.NATIVE_TOKEN)),
            0
        );

        poolDeployer = PoolDeployer(payable(missionCreator.missionIdToPoolDeployer(missionId)));
        uint256 tokensPoolDeployer = jbTokens.totalBalanceOf(address(poolDeployer), projectId);
        // Grossing the payment up to the net goal leaves a few wei of mint dust.
        assertApproxEqAbs(tokensPoolDeployer, _contributorTokens(payAmount) * 5 / 100, 100);
        // JB splits have 7 decimals of precision, so check up to 6 decimals
        assertApproxEqRel(address(poolDeployer).balance, terminalBalance * 5 / 100, 0.0000001e18);
    }

    function _slot0(PoolDeployer poolDeployer) internal view returns (uint160 price) {
        (price,,,) = StateLibrary.getSlot0(poolDeployer.posm().poolManager(), _poolKey(poolDeployer).toId());
    }

    function _poolKey(PoolDeployer poolDeployer) internal view returns (PoolKey memory) {
        return PoolKey({
            currency0: CurrencyLibrary.ADDRESS_ZERO,
            currency1: Currency.wrap(address(poolDeployer.token())),
            fee: poolDeployer.fee(),
            tickSpacing: poolDeployer.tickSpacing(),
            hooks: IHooks(poolDeployer.hookAddress())
        });
    }

    function testAMM() public {
        PoolDeployer poolDeployer = _fundedPoolDeployer();
        assertEq(poolDeployer.fee(), 10000);
        assertEq(poolDeployer.tickSpacing(), 100);
        poolDeployer.createAndAddLiquidity();
        assertEq(_slot0(poolDeployer), poolDeployer.startingPrice());
        // Rounding leaves dust only.
        assertLt(address(poolDeployer).balance, 0.001 ether);
    }

    function testAMMOnlyStartsANewPool() public {
        PoolDeployer poolDeployer = _fundedPoolDeployer();
        uint256 held = address(poolDeployer).balance;
        poolDeployer.posm().initializePool(_poolKey(poolDeployer), poolDeployer.startingPrice() * 2);

        vm.expectRevert(bytes("pool already exists"));
        poolDeployer.createAndAddLiquidity();
        assertEq(address(poolDeployer).balance, held);

        vm.prank(user2);
        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", user2));
        poolDeployer.setPool(10000, 60);

        vm.prank(user1);
        poolDeployer.setPool(10000, 60);
        poolDeployer.createAndAddLiquidity();
        assertEq(_slot0(poolDeployer), poolDeployer.startingPrice());
        assertLt(address(poolDeployer).balance, 0.001 ether);
    }

    function testRefundPeriod() public {
        uint256 missionId = _createTeamAndMission();
        vm.startPrank(user1);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);

        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);
        uint256 balance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balance, 0);

        uint256 payAmount = 1_000_000_000_000_000_000;
        terminal.pay{value: payAmount}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user1,
            0,
            "",
            new bytes(0)
        );
        uint256 balanceAfter1 = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balanceAfter1, _kept(payAmount));
        uint256 user1TokensAfter = jbTokens.totalBalanceOf(user1, projectId);
        assertEq(user1TokensAfter, _contributorTokens(payAmount));
        vm.stopPrank();

        vm.prank(user2);
        terminal.pay{value: payAmount/2}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user2,
            0,
            "",
            new bytes(0)
        );
        uint256 user2TokensAfter = jbTokens.totalBalanceOf(user2, projectId);
        assertEq(user2TokensAfter, _contributorTokens(payAmount / 2));

        uint256 user1BalanceBefore = address(user1).balance;
        uint256 user2BalanceBefore = address(user2).balance;
        skip(28 days);
        assertEq(missionCreator.stage(missionId), 3);


        vm.prank(user1);
        uint256 user1CashOutAmount = IJBMultiTerminal(address(terminal)).cashOutTokensOf(
            user1,
            projectId,
            user1TokensAfter,
            JBConstants.NATIVE_TOKEN,
            0,
            payable(user1),
            bytes(""));
        uint256 user1BalanceAfter = address(user1).balance;
        assertEq(user1CashOutAmount, _kept(payAmount));
        assertEq(user1BalanceAfter - user1BalanceBefore, _kept(payAmount));
        assertEq(jbTokens.totalBalanceOf(user1, projectId), 0);
        assertEq(jbTokens.totalBalanceOf(zero, projectId), 0);

        skip(28 days);
        // Refund period has passed
        vm.prank(user2);
        vm.expectRevert("Refund period has passed. Refunds are disabled.");
        IJBMultiTerminal(address(terminal)).cashOutTokensOf(
            user2,
            projectId,
            user2TokensAfter,
            JBConstants.NATIVE_TOKEN,
            0,
            payable(user2),
            bytes(""));


        uint256 treasuryBalanceBefore = address(TREASURY).balance;
        uint256 teamBalanceBefore = address(teamAddress).balance;
        uint256 terminalBalance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        vm.prank(teamAddress);
        uint256 payoutAmount = IJBMultiTerminal(address(terminal)).sendPayoutsOf(
            projectId,
            JBConstants.NATIVE_TOKEN,
            terminalBalance,
            uint32(uint160(JBConstants.NATIVE_TOKEN)),
            0
        );

        assertEq(address(TREASURY).balance - treasuryBalanceBefore, 0, "treasury already took its fee at contribution");
        assertApproxEqRel(teamAddress.balance - teamBalanceBefore, terminalBalance * 925 / 1000, 0.0000001e18);

    }

    function testNoTokenCashout() public {
        _createTeam();
        vm.startPrank(user1);
        uint256 missionId = _createMission(10_000_000_000_000_000_000, false);
        assertEq(missionCreator.stage(missionId), 1);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);

        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);
        uint256 balance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balance, 0);

        uint256 payAmount = 1_000_000_000_000_000_000;
        terminal.pay{value: payAmount}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user1,
            0,
            "",
            new bytes(0)
        );
        uint256 balanceAfter1 = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balanceAfter1, _kept(payAmount));
        uint256 tokensAfter1 = jbTokens.totalBalanceOf(user1, projectId);
        assertEq(tokensAfter1, _contributorTokens(payAmount));

        uint256 user1BalanceBefore = address(user1).balance;
        skip(28 days);
        assertEq(missionCreator.stage(missionId), 3);
        uint256 cashOutAmount = IJBMultiTerminal(address(terminal)).cashOutTokensOf(
            user1,
            projectId,
            tokensAfter1,
            JBConstants.NATIVE_TOKEN,
            0,
            payable(user1),
            bytes(""));
        uint256 user1BalanceAfter = address(user1).balance;
        assertEq(user1BalanceAfter - user1BalanceBefore, _kept(payAmount));
        uint256 tokensAfter2 = jbTokens.totalBalanceOf(user1, projectId);
        assertEq(tokensAfter2, 0);
    }

    function testNoTokenPayouts() public {
        _createTeam();
        vm.startPrank(user1);
        uint256 missionId = _createMission(10_000_000_000_000_000_000, false);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);

        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);
        uint256 balance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balance, 0);

        // Pay enough to pass goal and skip to deadline
        uint256 payAmount = _grossToMeet(10 ether);
        terminal.pay{value: payAmount}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user1,
            0,
            "",
            new bytes(0)
        );
        skip(28 days);

        uint256 terminalBalance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        uint256 treasuryBalanceBefore = address(TREASURY).balance;
        uint256 teamBalanceBefore = address(teamAddress).balance;
        vm.stopPrank();
        vm.prank(teamAddress);
        uint256 payoutAmount = IJBMultiTerminal(address(terminal)).sendPayoutsOf(
            projectId,
            JBConstants.NATIVE_TOKEN,
            terminalBalance,
            uint32(uint160(JBConstants.NATIVE_TOKEN)),
            0
        );

        PoolDeployer poolDeployer = PoolDeployer(payable(missionCreator.missionIdToPoolDeployer(missionId)));
        // JB splits have 7 decimals of precision, so check up to 6 decimals
        assertApproxEqRel(address(poolDeployer).balance, terminalBalance * 5/ 100, 0.0000001e18);
        assertEq(address(TREASURY).balance - treasuryBalanceBefore, 0, "treasury already took its fee at contribution");
        assertApproxEqRel(teamAddress.balance - teamBalanceBefore, terminalBalance * 925 / 1000, 0.0000001e18);
    }

    function testSetJBController() public {
        vm.prank(user1);
        missionCreator.setJBController(address(0));
        vm.prank(user2);
        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", user2));
        missionCreator.setJBController(address(0));
    }

    function testSetJBMultiTerminal() public {
        vm.prank(user1);
        missionCreator.setJBMultiTerminal(address(0));
        vm.prank(user2);
        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", user2));
        missionCreator.setJBMultiTerminal(address(0));
    }

    function testSetMoonDAOTreasury() public {
        vm.prank(user1);
        missionCreator.setMoonDAOTreasury(address(0));
        vm.prank(user2);
        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", user2));
        missionCreator.setMoonDAOTreasury(address(0));
    }

    function testSetMoonDAOTeam() public {
        vm.prank(user1);
        missionCreator.setMoonDAOTeam(address(moonDAOTeam));
        vm.prank(user2);
        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", user2));
        missionCreator.setMoonDAOTeam(address(moonDAOTeam));
    }

    function testSetMissionTable() public {
        vm.prank(user1);
        missionCreator.setMissionTable(address(missionTable));
        vm.prank(user2);
        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", user2));
        missionCreator.setMissionTable(address(missionTable));
    }

    function testSetJBProjects() public {
        vm.prank(user1);
        missionCreator.setJBProjects(address(JB_V5_PROJECTS));
        vm.prank(user2);
        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", user2));
        missionCreator.setJBProjects(address(JB_V5_PROJECTS));
    }

    function testSetFeeHookAddress() public {
        vm.prank(user1);
        missionCreator.setFeeHookAddress(address(0));
        vm.prank(user2);
        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", user2));
        missionCreator.setFeeHookAddress(address(0));
    }

    function testEnableRefunds() public {
        _createTeam();
        vm.startPrank(user1);
        uint256 missionId = _createMission(500_000_000_000_000_000, false);
        vm.stopPrank();
        assertEq(missionCreator.stage(missionId), 1);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);

        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);
        uint256 balance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balance, 0);

        uint256 payAmount = 1_000_000_000_000_000_000;
        vm.prank(user1);
        terminal.pay{value: payAmount}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user1,
            0,
            "",
            new bytes(0)
        );
        uint256 balanceAfter1 = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balanceAfter1, _kept(payAmount));
        uint256 user1TokensAfter = jbTokens.totalBalanceOf(user1, projectId);
        assertEq(user1TokensAfter, _contributorTokens(payAmount));
        vm.stopPrank();

        vm.prank(user2);
        terminal.pay{value: payAmount/2}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user2,
            0,
            "",
            new bytes(0)
        );
        uint256 user2TokensAfter = jbTokens.totalBalanceOf(user2, projectId);
        assertEq(user2TokensAfter, _contributorTokens(payAmount / 2));

        uint256 user1BalanceBefore = address(user1).balance;
        uint256 user2BalanceBefore = address(user2).balance;
        skip(28 days);
        assertEq(missionCreator.stage(missionId), 2);
        address approvalHookAddress = missionCreator.missionIdToApprovalHook(missionId);
        LaunchPadApprovalHook approvalHook = LaunchPadApprovalHook(approvalHookAddress);
        address payhookAddress = missionCreator.missionIdToPayHook(missionId);
        LaunchPadPayHook payhook = LaunchPadPayHook(payhookAddress);
        vm.startPrank(teamAddress);
        payhook.enableRefunds(true);
        vm.stopPrank();

        assertEq(missionCreator.stage(missionId), 3);


        vm.prank(user1);
        uint256 user1CashOutAmount = IJBMultiTerminal(address(terminal)).cashOutTokensOf(
            user1,
            projectId,
            user1TokensAfter,
            JBConstants.NATIVE_TOKEN,
            0,
            payable(user1),
            bytes(""));
        uint256 user1BalanceAfter = address(user1).balance;
        console.log("balance after", user1BalanceAfter);
        assertEq(user1CashOutAmount, _kept(payAmount));
        assertEq(user1BalanceAfter - user1BalanceBefore, _kept(payAmount));
        assertEq(jbTokens.totalBalanceOf(user1, projectId), 0);
        assertEq(jbTokens.totalBalanceOf(zero, projectId), 0);

        skip(28 days);
        // Refund period has passed
        vm.prank(user2);
        vm.expectRevert("Refund period has passed. Refunds are disabled.");
        IJBMultiTerminal(address(terminal)).cashOutTokensOf(
            user2,
            projectId,
            user2TokensAfter,
            JBConstants.NATIVE_TOKEN,
            0,
            payable(user2),
            bytes(""));


        uint256 treasuryBalanceBefore = address(TREASURY).balance;
        uint256 teamBalanceBefore = address(teamAddress).balance;
        uint256 terminalBalance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        vm.prank(teamAddress);
        uint256 payoutAmount = IJBMultiTerminal(address(terminal)).sendPayoutsOf(
            projectId,
            JBConstants.NATIVE_TOKEN,
            terminalBalance,
            uint32(uint160(JBConstants.NATIVE_TOKEN)),
            0
        );

        assertEq(address(TREASURY).balance - treasuryBalanceBefore, 0, "treasury already took its fee at contribution");
        assertApproxEqRel(teamAddress.balance - teamBalanceBefore, terminalBalance * 925 / 1000, 0.0000001e18);

    }

    function testEnableRefundsLate() public {
        _createTeam();
        vm.startPrank(user1);
        uint256 missionId = _createMission(500_000_000_000_000_000, false);
        vm.stopPrank();
        assertEq(missionCreator.stage(missionId), 1);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);

        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);
        uint256 balance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balance, 0);

        uint256 payAmount = 1_000_000_000_000_000_000;
        vm.prank(user1);
        terminal.pay{value: payAmount}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user1,
            0,
            "",
            new bytes(0)
        );
        uint256 balanceAfter1 = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balanceAfter1, _kept(payAmount));
        uint256 user1TokensAfter = jbTokens.totalBalanceOf(user1, projectId);
        assertEq(user1TokensAfter, _contributorTokens(payAmount));
        vm.stopPrank();

        vm.prank(user2);
        terminal.pay{value: payAmount/2}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user2,
            0,
            "",
            new bytes(0)
        );
        uint256 user2TokensAfter = jbTokens.totalBalanceOf(user2, projectId);
        assertEq(user2TokensAfter, _contributorTokens(payAmount / 2));

        uint256 user1BalanceBefore = address(user1).balance;
        uint256 user2BalanceBefore = address(user2).balance;
        skip(38 days);
        assertEq(missionCreator.stage(missionId), 2);
        address approvalHookAddress = missionCreator.missionIdToApprovalHook(missionId);
        LaunchPadApprovalHook approvalHook = LaunchPadApprovalHook(approvalHookAddress);
        address payhookAddress = missionCreator.missionIdToPayHook(missionId);
        LaunchPadPayHook payhook = LaunchPadPayHook(payhookAddress);
        vm.startPrank(teamAddress);
        payhook.enableRefunds(true);
        vm.stopPrank();

        assertEq(missionCreator.stage(missionId), 3);


        vm.prank(user1);
        uint256 user1CashOutAmount = IJBMultiTerminal(address(terminal)).cashOutTokensOf(
            user1,
            projectId,
            user1TokensAfter,
            JBConstants.NATIVE_TOKEN,
            0,
            payable(user1),
            bytes(""));
        uint256 user1BalanceAfter = address(user1).balance;
        console.log("balance after", user1BalanceAfter);
        assertEq(user1CashOutAmount, _kept(payAmount));
        assertEq(user1BalanceAfter - user1BalanceBefore, _kept(payAmount));
        assertEq(jbTokens.totalBalanceOf(user1, projectId), 0);
        assertEq(jbTokens.totalBalanceOf(zero, projectId), 0);

        skip(18 days);
        // Refund period has passed
        vm.prank(user2);
        vm.expectRevert("Refund period has passed. Refunds are disabled.");
        IJBMultiTerminal(address(terminal)).cashOutTokensOf(
            user2,
            projectId,
            user2TokensAfter,
            JBConstants.NATIVE_TOKEN,
            0,
            payable(user2),
            bytes(""));


        uint256 treasuryBalanceBefore = address(TREASURY).balance;
        uint256 teamBalanceBefore = address(teamAddress).balance;
        uint256 terminalBalance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        vm.prank(teamAddress);
        uint256 payoutAmount = IJBMultiTerminal(address(terminal)).sendPayoutsOf(
            projectId,
            JBConstants.NATIVE_TOKEN,
            terminalBalance,
            uint32(uint160(JBConstants.NATIVE_TOKEN)),
            0
        );

        assertEq(address(TREASURY).balance - treasuryBalanceBefore, 0, "treasury already took its fee at contribution");
        assertApproxEqRel(teamAddress.balance - teamBalanceBefore, terminalBalance * 925 / 1000, 0.0000001e18);

    }

    function testEnableRefundsEarly() public {
        _createTeam();
        vm.startPrank(user1);
        uint256 missionId = _createMission(500_000_000_000_000_000, false);
        vm.stopPrank();
        assertEq(missionCreator.stage(missionId), 1);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);

        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);
        uint256 balance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balance, 0);

        uint256 payAmount = 1_000_000_000_000_000_000;
        vm.prank(user1);
        terminal.pay{value: payAmount}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user1,
            0,
            "",
            new bytes(0)
        );
        uint256 balanceAfter1 = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        assertEq(balanceAfter1, _kept(payAmount));
        uint256 user1TokensAfter = jbTokens.totalBalanceOf(user1, projectId);
        assertEq(user1TokensAfter, _contributorTokens(payAmount));
        vm.stopPrank();

        vm.prank(user2);
        terminal.pay{value: payAmount/2}(
            projectId,
            JBConstants.NATIVE_TOKEN,
            0,
            user2,
            0,
            "",
            new bytes(0)
        );
        uint256 user2TokensAfter = jbTokens.totalBalanceOf(user2, projectId);
        assertEq(user2TokensAfter, _contributorTokens(payAmount / 2));

        uint256 user1BalanceBefore = address(user1).balance;
        uint256 user2BalanceBefore = address(user2).balance;
        skip(18 days);
        assertEq(missionCreator.stage(missionId), 2);
        address approvalHookAddress = missionCreator.missionIdToApprovalHook(missionId);
        LaunchPadApprovalHook approvalHook = LaunchPadApprovalHook(approvalHookAddress);
        address payhookAddress = missionCreator.missionIdToPayHook(missionId);
        LaunchPadPayHook payhook = LaunchPadPayHook(payhookAddress);
        vm.startPrank(teamAddress);
        payhook.enableRefunds(true);
        vm.stopPrank();
        skip(10 days);

        assertEq(missionCreator.stage(missionId), 3);


        vm.prank(user1);
        uint256 user1CashOutAmount = IJBMultiTerminal(address(terminal)).cashOutTokensOf(
            user1,
            projectId,
            user1TokensAfter,
            JBConstants.NATIVE_TOKEN,
            0,
            payable(user1),
            bytes(""));
        uint256 user1BalanceAfter = address(user1).balance;
        console.log("balance after", user1BalanceAfter);
        assertEq(user1CashOutAmount, _kept(payAmount));
        assertEq(user1BalanceAfter - user1BalanceBefore, _kept(payAmount));
        assertEq(jbTokens.totalBalanceOf(user1, projectId), 0);
        assertEq(jbTokens.totalBalanceOf(zero, projectId), 0);

        skip(28 days);
        // Refund period has passed
        vm.prank(user2);
        vm.expectRevert("Refund period has passed. Refunds are disabled.");
        IJBMultiTerminal(address(terminal)).cashOutTokensOf(
            user2,
            projectId,
            user2TokensAfter,
            JBConstants.NATIVE_TOKEN,
            0,
            payable(user2),
            bytes(""));


        uint256 treasuryBalanceBefore = address(TREASURY).balance;
        uint256 teamBalanceBefore = address(teamAddress).balance;
        uint256 terminalBalance = jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN);
        vm.prank(teamAddress);
        uint256 payoutAmount = IJBMultiTerminal(address(terminal)).sendPayoutsOf(
            projectId,
            JBConstants.NATIVE_TOKEN,
            terminalBalance,
            uint32(uint160(JBConstants.NATIVE_TOKEN)),
            0
        );

        assertEq(address(TREASURY).balance - treasuryBalanceBefore, 0, "treasury already took its fee at contribution");
        assertApproxEqRel(teamAddress.balance - teamBalanceBefore, terminalBalance * 925 / 1000, 0.0000001e18);

    }

    /// @notice The fee is taken when the contribution arrives. A missed goal
    ///         refunds 97.5%. Meeting the goal is judged on what the mission keeps.
    function testTreasuryFeeOnPayRefundAndGoal() public {
        _createTeam();
        vm.prank(user1);
        uint256 missionId = _createMission(10 ether, false);
        uint256 projectId = missionCreator.missionIdToProjectId(missionId);
        IJBTerminal terminal = jbDirectory.primaryTerminalOf(projectId, JBConstants.NATIVE_TOKEN);

        uint256 shortPay = 1 ether;
        uint256 treasuryBefore = address(TREASURY).balance;
        vm.prank(user1);
        terminal.pay{value: shortPay}(projectId, JBConstants.NATIVE_TOKEN, 0, user1, 0, "", new bytes(0));
        assertEq(address(TREASURY).balance - treasuryBefore, TreasuryFeeMath.fee(shortPay));
        assertEq(
            jbTerminalStore.balanceOf(address(terminal), projectId, JBConstants.NATIVE_TOKEN),
            _kept(shortPay)
        );
        assertEq(missionCreator.stage(missionId), 1);

        skip(28 days);
        assertEq(missionCreator.stage(missionId), 3, "missed net goal opens refunds");
        uint256 tokens = jbTokens.totalBalanceOf(user1, projectId);
        uint256 before = address(user1).balance;
        vm.prank(user1);
        uint256 refunded = IJBMultiTerminal(address(terminal)).cashOutTokensOf(
            user1, projectId, tokens, JBConstants.NATIVE_TOKEN, 0, payable(user1), bytes("")
        );
        assertEq(refunded, _kept(shortPay), "refund is 97.5%");
        assertEq(address(user1).balance - before, _kept(shortPay));
        assertEq(address(TREASURY).balance - treasuryBefore, TreasuryFeeMath.fee(shortPay), "treasury keeps the fee");

        vm.prank(user1);
        uint256 met = _createMission(10 ether, false);
        uint256 metProject = missionCreator.missionIdToProjectId(met);
        IJBTerminal metTerminal = jbDirectory.primaryTerminalOf(metProject, JBConstants.NATIVE_TOKEN);
        uint256 gross = _grossToMeet(10 ether);
        vm.prank(user2);
        metTerminal.pay{value: gross}(metProject, JBConstants.NATIVE_TOKEN, 0, user2, 0, "", new bytes(0));
        skip(28 days);
        assertEq(missionCreator.stage(met), 2, "stage flips when the kept balance reaches the goal");
        assertGe(jbTerminalStore.balanceOf(address(metTerminal), metProject, JBConstants.NATIVE_TOKEN), 10 ether);
    }

}

