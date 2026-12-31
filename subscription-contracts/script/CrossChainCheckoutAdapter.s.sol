pragma solidity ^0.8.20;

import "forge-std/Script.sol";
import "../src/CrossChainCheckoutAdapter.sol";
import "../src/CrossChainMinter.sol";

/**
Deploys CrossChainCheckoutAdapter on Arbitrum and points the CrossChainMinter at it,
so cross-chain citizen mints from Base and Ethereum go through CitizenCheckout.

forge script script/CrossChainCheckoutAdapter.s.sol --rpc-url arbitrum --broadcast

setCitizenAddress is onlyOwner. If PRIVATE_KEY is not the minter owner, the script
only deploys and the owner calls `setCitizenAddress(adapter)` afterwards.
*/
contract MyScript is Script {
    // CitizenCheckoutV2. The first checkout is no longer allowed to mint.
    address constant CHECKOUT = 0xf4C5B94d830A64fC05b314fEfD722d70d8C97DD2;
    address constant MINTER = 0x613B64AE4A5f5354bA15c9e5c988A6A32c14b6da;

    function run() external {
        require(block.chainid == 42161, "arbitrum only");
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(deployerPrivateKey);
        vm.startBroadcast(deployerPrivateKey);

        CrossChainCheckoutAdapter adapter = new CrossChainCheckoutAdapter(CHECKOUT, MINTER);
        console.log("adapter", address(adapter));

        CrossChainMinter minter = CrossChainMinter(MINTER);
        if (minter.owner() == deployer) {
            minter.setCitizenAddress(address(adapter));
            console.log("minter now mints through", minter.citizenAddress());
        } else {
            console.log("owner must call setCitizenAddress(adapter):", minter.owner());
        }

        vm.stopBroadcast();
    }
}
