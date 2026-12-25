// SPDX-License-Identifier: MIT

pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import "../src/tables/CitizenTableV2.sol";

contract MockCitizenOwner {
    mapping(uint256 => address) private _owners;

    function setOwner(uint256 id, address account) external {
        _owners[id] = account;
    }

    function ownerOf(uint256 id) external view returns (address account) {
        account = _owners[id];
        require(account != address(0), "ERC721: invalid token ID");
    }
}

contract MoonDAOCitizenTableTest is Test {
    MoonDAOCitizenTable private moonDAOCitizenTable;
    MockCitizenOwner private citizen;
    address private owner = address(0x123);
    address private citizenOwner = address(0x456);
    address private stranger = address(0x789);

    function setUp() public {
        vm.startPrank(owner);
        moonDAOCitizenTable = new MoonDAOCitizenTable("CITIZENTABLEV2");
        citizen = new MockCitizenOwner();
        citizen.setOwner(1, citizenOwner);
        moonDAOCitizenTable.setCitizenAddress(address(citizen));
        vm.stopPrank();
    }

    function testAddMultipleColumns() public {
        vm.startPrank(owner);

        moonDAOCitizenTable.addColumn("newColumn1", "text");
        moonDAOCitizenTable.addColumn("newColumn2", "text");

        vm.stopPrank();
    }

    function testDynamicUpdate() public {
        vm.startPrank(owner);

        string[] memory columns = new string[](2);
        columns[0] = "newColumn1";
        columns[1] = "newColumn2";

        string[] memory updateValues = new string[](2);
        updateValues[0] = "updatedValue1";
        updateValues[1] = "updatedValue2";

         moonDAOCitizenTable.updateTableDynamic(1, columns, updateValues);
    
        vm.stopPrank();
    }

    function testDeleteColumn() public {
        vm.startPrank(owner);

        moonDAOCitizenTable.deleteColumn("newColumn1");

        vm.stopPrank();
    }

    function testCitizenOwnerCanUpdateOwnRow() public {
        string[] memory columns = new string[](1);
        columns[0] = "name";
        string[] memory updateValues = new string[](1);
        updateValues[0] = "Ada";

        vm.prank(citizenOwner);
        moonDAOCitizenTable.updateTableDynamic(1, columns, updateValues);
    }

    function testStrangerCannotUpdateAnotherCitizen() public {
        string[] memory columns = new string[](1);
        columns[0] = "name";
        string[] memory updateValues = new string[](1);
        updateValues[0] = "Taken";

        vm.prank(stranger);
        vm.expectRevert("Only the citizen can update");
        moonDAOCitizenTable.updateTableDynamic(1, columns, updateValues);
    }

    function testStrangerCannotDeleteAnotherCitizen() public {
        vm.prank(stranger);
        vm.expectRevert("Only the citizen can update");
        moonDAOCitizenTable.deleteFromTable(1);
    }

    function testCitizenOwnerCanDeleteOwnRow() public {
        vm.prank(citizenOwner);
        moonDAOCitizenTable.deleteFromTable(1);
    }
}
