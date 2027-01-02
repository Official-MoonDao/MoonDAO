// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Script.sol";
import {DateTimeLib} from "solady/utils/DateTimeLib.sol";

interface IChainlinkFeed {
    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80);
}

/// @notice Shared by the scripts that write Transaction Builder files for the
///         Admin Safe and turn dollar prices into ETH. Each script takes the
///         ETH price as an input, and this contract refuses one that is absurd,
///         or that is more than 2% from the Chainlink feed on Arbitrum.
abstract contract SafeBatchScript is Script {
    /// @dev Arbitrum, 2 of 4.
    address constant SAFE = 0x29B0D7d7f0C88Ce0DF1De5888b37B90A6faF75cB;
    address constant CITIZEN = 0x6E464F19e0fEF3DB0f3eF9FD3DA91A297DbFE002;
    address constant CREATE2 = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    IChainlinkFeed constant ETH_USD_FEED = IChainlinkFeed(0x639Fe6ab55C921f74e7fac1ee960C0B6293ba612);

    uint256 constant ONE_YEAR = 365 days;
    uint256 constant USD = 1e8;
    uint256 constant MIN_ETH_USD = 300 * USD;
    uint256 constant MAX_ETH_USD = 20_000 * USD;
    uint256 constant MAX_DEVIATION_BPS = 200;
    /// @dev The feed updates at least once a day.
    uint256 constant MAX_FEED_AGE = 25 hours;
    uint256 constant MAX_BLOCK_AGE = 1 hours;

    struct Call {
        address to;
        uint256 value;
        bytes data;
        string note;
    }

    Call[] internal calls;

    /// @notice `"1605.47"` to 8 decimals, which is what Chainlink uses.
    function parseUsd(string memory price) public pure returns (uint256) {
        string[] memory parts = vm.split(price, ".");
        require(parts.length == 1 || parts.length == 2, "ETH price: use a plain number like 1605.47");
        uint256 usd = vm.parseUint(parts[0]) * USD;
        if (parts.length == 2) {
            uint256 digits = bytes(parts[1]).length;
            require(digits > 0 && digits <= 8, "ETH price: use a plain number like 1605.47");
            usd += vm.parseUint(parts[1]) * 10 ** (8 - digits);
        }
        return usd;
    }

    /// @notice Reverts unless `ethUsd` is a believable price right now.
    function checkPrice(uint256 ethUsd) public {
        require(ethUsd >= MIN_ETH_USD && ethUsd <= MAX_ETH_USD, "ETH price: outside $300 to $20,000");
        require(block.chainid == 42161, "run with an Arbitrum --fork-url");
        require(block.timestamp + MAX_BLOCK_AGE > vm.unixTime() / 1000, "the RPC is more than an hour behind");
        (, int256 answer,, uint256 updatedAt,) = ETH_USD_FEED.latestRoundData();
        require(answer > 0 && updatedAt + MAX_FEED_AGE > block.timestamp, "the Chainlink price is stale");
        uint256 feed = uint256(answer);
        uint256 gap = feed > ethUsd ? feed - ethUsd : ethUsd - feed;
        require(gap * 10_000 <= feed * MAX_DEVIATION_BPS, "ETH price: more than 2% from Chainlink");
    }

    /// @dev Dollars to wei, rounded to 0.00001 ETH so signers see a short number.
    function toWei(uint256 usd, uint256 ethUsd) internal pure returns (uint256) {
        return (usd * 1e18 / ethUsd + 5e12) / 1e13 * 1e13;
    }

    function usdOf(uint256 weiAmount, uint256 ethUsd) internal pure returns (string memory) {
        uint256 cents = (weiAmount * ethUsd / 1e18 + 5e5) / 1e6;
        return string.concat("$", _fixed(cents, 2));
    }

    function ethOf(uint256 weiAmount) internal pure returns (string memory) {
        return string.concat(_fixed(weiAmount / 1e13, 5), " ETH");
    }

    function _fixed(uint256 value, uint256 decimals) private pure returns (string memory) {
        string memory fraction = vm.toString(value % 10 ** decimals);
        while (bytes(fraction).length < decimals) fraction = string.concat("0", fraction);
        return string.concat(vm.toString(value / 10 ** decimals), ".", fraction);
    }

    function _add(address to, bytes memory data, string memory note) internal {
        calls.push(Call(to, 0, data, note));
    }

    function _addWithValue(address to, uint256 value, bytes memory data, string memory note) internal {
        calls.push(Call(to, value, data, note));
    }

    /// @notice The Safe that signs the file.
    function safe() public view virtual returns (address) {
        return SAFE;
    }

    /// @dev A CREATE2 deployment. Anyone can send the same bytes first, and the
    ///      batch would then fail on the repeat, so it is left out if the code
    ///      is already there.
    function _deploy(bytes32 salt, bytes memory init, string memory name) internal returns (address deployed) {
        deployed = vm.computeCreate2Address(salt, keccak256(init), CREATE2);
        if (deployed.code.length > 0) {
            console.log("Already deployed, left out of the batch:", name, deployed);
            return deployed;
        }
        _add(CREATE2, abi.encodePacked(salt, init), string.concat("Deploy ", name, " at ", vm.toString(deployed)));
    }

    function batch() external view returns (Call[] memory) {
        return calls;
    }

    /// @dev Writes the Transaction Builder file and prints every call.
    function _write(string memory output, string memory name, string memory description) internal {
        string memory txs;
        console.log(name);
        console.log(description);
        for (uint256 i = 0; i < calls.length; i++) {
            txs = string.concat(
                txs,
                i == 0 ? "" : ",",
                "{\"to\":\"", vm.toString(calls[i].to),
                "\",\"value\":\"", vm.toString(calls[i].value),
                "\",\"data\":\"", vm.toString(calls[i].data),
                "\",\"contractMethod\":null,\"contractInputsValues\":null}"
            );
            console.log(string.concat(vm.toString(i + 1), ". ", calls[i].note));
            console.log("   to", calls[i].to);
        }
        vm.writeFile(
            output,
            string.concat(
                "{\"version\":\"1.0\",\"chainId\":\"42161\",\"createdAt\":0,\"meta\":{\"name\":\"", name,
                "\",\"description\":\"", description,
                "\",\"txBuilderVersion\":\"1.16.5\",\"createdFromSafeAddress\":\"", vm.toString(safe()),
                "\"},\"transactions\":[", txs, "]}"
            )
        );
        console.log("Wrote", output);
    }

    function _madeAt(uint256 ethUsd) internal view returns (string memory) {
        (uint256 year, uint256 month, uint256 day) = DateTimeLib.timestampToDate(block.timestamp);
        return string.concat(
            "Made on ", vm.toString(year), month < 10 ? "-0" : "-", vm.toString(month), day < 10 ? "-0" : "-",
            vm.toString(day), " at ETH = ", usdOf(1 ether, ethUsd), ". ALWAYS MAKE THIS FILE AGAIN ON SIGNING DAY. "
        );
    }
}
