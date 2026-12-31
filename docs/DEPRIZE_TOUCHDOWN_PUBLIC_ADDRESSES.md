# Public Touchdown — 2026-10-27 deploy

Broadcast from deployer `0x3c5e2fe76478E99d94D3ca8BfA5154907a52E011`.
Do not invent addresses. The Arbitrum market was seeded on 30 Oct 2026.
The executive Safe registered and opened it on the same registry (below).

## Sepolia (chain 11155111) — live

UI pointer cut over. `/deprize/sep/1` is this prize.

| Slot | Value | Notes |
|---|---|---|
| DePrizeRegistry | `0x342fC1Ab7CAcc71d13274D3979EAE17Cf8e93555` | Owner = deployer; `pendingOwner` = Safe `0xE5148e4399e3D849F629E0FECEcf6fC986e96127` (`acceptOwnership`). Tx `0x459da247…93736b7d`, block **12008593** |
| DePrizeMint | `0xbed33e958Bc04651cd879Fe2c5AC2175Dd938571` | Same pending Safe. Tx `0x7ef60d39…cbf9369`, block **12008594** |
| DePrizeRedeem | `0x1d6122041549a86E84CC3fc0F3b50E7c4420c4Ee` | Tx `0x6a5a363f…064fdd5a`, block **12008595** |
| MissionCreator | `0xe103fBE8a0A04d6664755aDa6D2da3D66d3c394a` | TreasuryPayHook inside. Tx `0x68115510…41ab819f`, block **12008599** |
| TreasuryPayHook | `0x0D3174BBcc124bb65f92f959C4d3645E1822866A` | 2.5% launchpad fee sink |
| MissionTable | `0x41a647F3e33E8ECF22a5A2081d44bE3524E55246` | Fresh `DEPRIZEMISSION`. Owner transferred to Safe `0xE5148e4399e3D849F629E0FECEcf6fC986e96127` |
| question | `deprize:sepolia:touchdown-public:v1` | |
| questionId | `0x630a9aa92836f37341432d49dc77b38fcf42e7537d7b5f4aee2f015c816aeb41` | |
| conditionId | `0x22a799811d0cd27383ef76b92523264933de70d3ff5a5317b61375e1b4fbe473` | Oracle = Safe `0xE5148e…6127`, 7 slots |
| market | `0xef2D94be6FccD4421085Eb4eb14B4398C77e58c7` | Stock LMSR, fee `2e16`, owner = Safe |
| jbProjectId | `281` | missionId `0` |
| payHook | `0x1C0cfebeeA9A147C6e28E0dc37230De81E7A33E0` | Owner = Safe. `setDePrizeRegistry` still needs the Safe |
| deprizeId | `1` | OPEN. Roster `[601, 602, 603, 604, 605, 606, 24]` |
| seed | 0.056 ETH | 0.008 ETH × 7 |
| sunset | `1856217894` | |
| compliance signer | deployer | |

A stale MissionCreator from an outdated artifact sits at
`0x782C5077fA195316DbD0728582AebD917B613E52` and is unused.

Safe still has to call `payHook.setDePrizeRegistry(registry)` (write-once).
Until it lands, the hook treats every Juicebox pay, including each bet's 5%
slice, as a plain launchpad contribution: 2.5% goes to the TreasuryPayHook
and tokens mint at 97.5% weight. Latch before the first bet.

Previous registry `0x7208B0Ba9B1013000b8D30b60A462079300984E2` still holds
the earlier Touchdown generations and Night Shift (3), First Tracks (5) and
Water Ice (6). The app reads one registry per chain, so after this cutover
those three Sepolia races are not on the new registry.

Forecasts on Sepolia are keyed by prize id. One zero-power row from the old
id 1 (`{"5":100}`, Open Field on the 6-slot roster) now reads as ispace.

## Arbitrum One (chain 42161) — prize 1 open

Broadcast 30 Oct 2026 from deployer `0x3c5e2fe76478E99d94D3ca8BfA5154907a52E011`.
The app reads this registry. Prize id 1 is open, and a forecast on that page
uses vote id 1. `complianceSigner` is the deployer. Registry `count()` is 1.

| Slot | Value | Notes |
|---|---|---|
| DePrizeRegistry | `0x5620749d0579ff08D0DD2389CF9040523DD7B8ea` | Owner = executive Safe `0xdFc31084ad3887076913e5d0759a27C65A3C5291`. Tx `0x3f0b5468…3eeed6`, block **518890846** |
| DePrizeMint | `0x4e9417f09d3b846C7c06016f96206B4548018245` | Same owner. Bound to the markets of prizes 1–3. The site bets through this one |
| DePrizeMint (previous) | `0x1D58652aC8dF5dDc762F0D2b531BA3f178f67765` | Same owner. `complianceSigner` is the deployer. Tx `0xd7af60bc…2176d9a`, block **518890870** |
| DePrizeRedeem | `0x0aeB11c3527DBa0f1081c17C597582DF86E47F06` | Tx `0x052b00ef…14d4187`, block **518890892** |
| MissionCreator | `0x6dB622369C46F9480915AE8394e6202C000D7CFb` | Deployer-owned. Tx `0xe08b2c1a…d4e2cd6`, block **518890970** |
| TreasuryPayHook | `0x75e5441984Ac6850733425cb502d6ec77C79BACa` | Treasury `0xAF26a002d716508b7e375f1f620338442F5470c0` |
| MissionTable | `0xA4cdEEACE0837292C20B3e904255c9846Ec8856B` | Fresh `DEPRIZEMISSION`. Owner = executive Safe |
| question | `deprize:arbitrum:touchdown-public:v1` | |
| questionId | `0xd81ff517bc437933758e3679c1107fca6983ca98f2798926af562ab5bdf4b32e` | |
| conditionId | `0x74903435e83c31673d67ceb23e243c99f4a95d0fe451ad2a62d5f4221ae532fa` | Oracle = treasury. 7 slots, unresolved. Tx `0x2ff2b7d3…a9f9602` |
| market | `0x8dD77065A0934F3Cea5c7b8d58e9F5A966B1Da2d` | H-01 `createLMSRWithTWAP`, fee `2e16`, funding 0.056 ETH, stage running. Owner = executive Safe. Tx `0x75ef5fcf…7b10256`, ownership `0xa1ceadb2…726b286` |
| jbProjectId | `87` | missionId `0`. Tx `0xe9eb0709…0e3a5098` |
| payHook | `0xC3051321c106aeEc0926b18084eEfDE073041614` | Owner = executive Safe. `deprizeRegistry` is still unset |
| sunset | `1856458310` | 29 Oct 2028, 11:51 AM PDT |
| roster | `[601, 602, 603, 604, 605, 606, 24]` | |

The executive Safe is 3 of 5 on chain. The deployer is not an owner.
The six calls below were one transaction, in this order. `open` was last.
They have executed: `count()` is 1 and `state(1)` is OPEN.

An executive Safe owner ran this from `ui/` on
`cursor/arbitrum-touchdown-market-8042`. Their key added the HSM
`0xb206325E6562517532686dFeeEaD4C104D9F5d32` as a proposer and queued the
batch. That signature counted as one of three.

```
cd ui && yarn
SAFE_OWNER_PK=0x<executive-safe-owner> \
  yarn tsx --tsconfig tsconfig.json scripts/propose-touchdown-arbitrum-safe.ts
```

The script refuses to run if the registry count is no longer 0.
`setComplianceSigner` uses the address of the local
`DEPRIZE_COMPLIANCE_SIGNER_KEY`, which is the deployer. Confirm production
signs with that key before executing.

1. `0xC3051321c106aeEc0926b18084eEfDE073041614` `setDePrizeRegistry`
   `0x14c413ea0000000000000000000000005620749d0579ff08d0dd2389cf9040523dd7b8ea`
2. `0x5620749d0579ff08D0DD2389CF9040523DD7B8ea` `register(87, [601–606, 24], 1856458310)`
   `0x1970b05a00000000000000000000000000000000000000000000000000000000000000570000000000000000000000000000000000000000000000000000000000000060000000000000000000000000000000000000000000000000000000006ea74e4600000000000000000000000000000000000000000000000000000000000000070000000000000000000000000000000000000000000000000000000000000259000000000000000000000000000000000000000000000000000000000000025a000000000000000000000000000000000000000000000000000000000000025b000000000000000000000000000000000000000000000000000000000000025c000000000000000000000000000000000000000000000000000000000000025d000000000000000000000000000000000000000000000000000000000000025e0000000000000000000000000000000000000000000000000000000000000018`
3. `0x5620749d0579ff08D0DD2389CF9040523DD7B8ea` `setCondition(1, conditionId)`
   `0x87c357a3000000000000000000000000000000000000000000000000000000000000000174903435e83c31673d67ceb23e243c99f4a95d0fe451ad2a62d5f4221ae532fa`
4. `0x1D58652aC8dF5dDc762F0D2b531BA3f178f67765` `setMarket(1, market)`
   `0xf4b2ad1400000000000000000000000000000000000000000000000000000000000000010000000000000000000000008dd77065a0934f3cea5c7b8d58e9f5a966b1da2d`
5. `0x1D58652aC8dF5dDc762F0D2b531BA3f178f67765` `setComplianceSigner(deployer)`
   `0x73fe79440000000000000000000000003c5e2fe76478e99d94d3ca8bfa5154907a52e011`
6. `0x5620749d0579ff08D0DD2389CF9040523DD7B8ea` `open(1)`
   `0x690e7c090000000000000000000000000000000000000000000000000000000000000001`

Do not broadcast the provision script again. The spec records the mission and
market, and a re-run skips both. A second market would take another 0.056 ETH.

## First Tracks — Sepolia prize 2 (2026-11-24)

Broadcast from deployer `0x3c5e2fe76478E99d94D3ca8BfA5154907a52E011` on the
public Sepolia registry above. Spec:
`ui/scripts/races/first-tracks-sepolia.json`. Do not run it again. The spec
records the mission and market.

| Slot | Value | Notes |
|---|---|---|
| question | `deprize:sepolia:first-tracks-public:v1` | |
| questionId | `0x5708489e20ecc5649f450d793652ce2367dbeb4f985c526e228d27b3f52d1e6a` | Not stored on-chain |
| conditionId | `0x602d09cb67c30b7a27a671f56346d8549ee5b51d1060a6dd773b2d86927cca2b` | Oracle = Safe `0xE5148e…6127`, 6 slots. Tx `0xe54182d0…a9b9724f` |
| market | `0xD47bBD3F8D02B6f822Ef18A53d25fd3CAF003afE` | Stock LMSR, fee `2e16`, owner = Safe. Tx `0xd0dc2a5e…e6b68b27`. Ownership `0xc1ed6ab2…df9039f8` |
| jbProjectId | `282` | missionId `1`. Tx `0x32e231bc…ce389549` |
| payHook | `0x0454c7f7C7234661BB43be7Cb1665c3934c1c530` | Owner = Safe. `deprizeRegistry` is still unset |
| deprizeId | `2` | OPEN. Roster `[631, 632, 633, 634, 635, 24]`. Register `0x6be38667…d1222337`, `setCondition` `0x6c722b79…978b100e`, `setMarket` `0x3125dd3c…fccdb97f`, `open` `0xa904f427…8eb5f0be` |
| seed | 0.048 ETH | 0.008 ETH × 6 |
| sunset | `1858629099` | |
| compliance signer | deployer | Unchanged. Shared with Touchdown |

The Safe still has to call `setDePrizeRegistry` on this pay hook before the
first bet. To `0x0454c7f7C7234661BB43be7Cb1665c3934c1c530`, data
`0x14c413ea000000000000000000000000342fc1ab7cacc71d13274d3979eae17cf8e93555`.
The deployer cannot send it. Registry and mint owners are still the deployer;
the Safe remains `pendingOwner`.

## First Tracks — Arbitrum prize 2 open (2026-11-25)

Broadcast 24 Nov 2026 from deployer `0x3c5e2fe76478E99d94D3ca8BfA5154907a52E011`
on the public Arbitrum registry above, then registered and opened by the
executive Safe on 25 Nov 2026. Spec: `ui/scripts/races/first-tracks-public.json`.
Do not run it again. The spec records the mission and market. A second market
would take another 0.048 ETH.

Registry `count()` is 2 and `state(2)` is OPEN. Read from Arbitrum One on
26 Nov 2026. The app lists this prize at `/deprize/arb/2`.

| Slot | Value | Notes |
|---|---|---|
| question | `deprize:arbitrum:first-tracks-public:v1` | |
| questionId | `0xee977158d810dfa023735162257bcf562903dbb800447b7c20f1cd01d8c2d0de` | Not stored on-chain |
| conditionId | `0x380b57c4342eef02f49e3231460de2a70afec134f5a7aadd7ad7d8ac33595756` | Oracle = treasury `0xAF26a002d716508b7e375f1f620338442F5470c0`, 6 slots. Stored in the registry by `setCondition(2)`. Tx `0xe040439c02fc2c7603b083ebac8989fd2b4f8ab76506d9bfcf546d4c32ea1b4a` |
| market | `0xb71E299b98dC6e0DAa65750CB9aa942348120Bf6` | `createLMSRWithTWAP`, fee `2e16`, funding 0.048 ETH, stage running. Owner = executive Safe. `marketOf(2)` on DePrizeMint returns this address. Tx `0xbf7554dcdedd55edadfaab42ba99411a40521a7d62b63c61bbd00105cf2586dc`. Ownership `0xec49470ae7b6a3c58fac31c4288eee2d93a92f99e29b47b1f4a8e2d33a51651d` |
| jbProjectId | `88` | missionId `1`. Tx `0x54901ff3077694a12ca885650dfafd3bf63b3e630e6eb71d33b35e5a346cd700` |
| payHook | `0xe668A95289A8B736FC2e500A98Bae3417DBAf350` | Owner = executive Safe. `deprizeRegistry` is latched to the public registry |
| deprizeId | `2` | OPEN. Roster `[631, 632, 633, 634, 635, 24]` |
| seed | 0.048 ETH | 0.008 ETH × 6 |
| sunset | `1858641089` | 24 Nov 2028, 01:11:29 UTC |
| compliance signer | deployer | Unchanged. Shared with Touchdown. The batch did not call `setComplianceSigner` |

Register and open transaction
[`0xc1a900fa619d940fc2d254e393ad38b7cf9be7653a6c1c8610043b38a8e308a4`](https://arbiscan.io/tx/0xc1a900fa619d940fc2d254e393ad38b7cf9be7653a6c1c8610043b38a8e308a4),
Arbitrum block **527492845**, 25 Nov 2026, 17:39:21 UTC. It was executive Safe
nonce 60, one MultiSend with five calls, and `open` was last:

1. `0xe668A95289A8B736FC2e500A98Bae3417DBAf350` `setDePrizeRegistry`
2. `0x5620749d0579ff08D0DD2389CF9040523DD7B8ea` `register(88, [631–635, 24], 1858641089)`
3. `0x5620749d0579ff08D0DD2389CF9040523DD7B8ea` `setCondition(2, conditionId)`
4. `0x1D58652aC8dF5dDc762F0D2b531BA3f178f67765` `setMarket(2, market)`
5. `0x5620749d0579ff08D0DD2389CF9040523DD7B8ea` `open(2)`

## Water Ice — Sepolia prize 3 (2026-12-11)

Broadcast from deployer `0x3c5e2fe76478E99d94D3ca8BfA5154907a52E011` on the
public Sepolia registry above. Spec:
`ui/scripts/races/water-ice-sepolia.json`. Do not run it again. The spec
records the mission and market.

| Slot | Value | Notes |
|---|---|---|
| question | `deprize:sepolia:water-ice-public:v1` | |
| questionId | `0x5a7572a058e1f225297ef7edf78c393938f1346ddf185428fc0ab551cf3a22b8` | Not stored on-chain |
| conditionId | `0x6af96b21f02f4ddcdb937c41002224ed1cb2c2e2518c27ed2636c79e579b9ca6` | Oracle = Safe `0xE5148e…6127`, 6 slots. Tx `0x6c990be0…8942cbf1` |
| market | `0x885eA897CEEBCcF3C5BC5a63BfDF1ae27B1BC4Fa` | Stock LMSR, fee `2e16`, owner = Safe. Tx `0x46ee9825…dbe17893`. Ownership `0xbca0389f…e67260ef` |
| jbProjectId | `283` | missionId `2`. Tx `0x398f6050…d1e3b30f` |
| payHook | `0x082f682386aA835C384022526E30c766555a17cb` | Owner = Safe. `deprizeRegistry` is still unset |
| deprizeId | `3` | OPEN. Roster `[641, 642, 643, 644, 645, 24]`. Register `0x277792dd…8bb416ac7`, `setCondition` `0x3059e49a…f40bb4c`, `setMarket` `0xa86ebf17…5ce337b`, `open` `0xa67581a8…8281229` |
| seed | 0.048 ETH | 0.008 ETH × 6 |
| sunset | `1860080004` | 10 Dec 2028, 16:53:24 UTC |
| compliance signer | deployer | Unchanged. Shared with Touchdown and First Tracks |

The Safe still has to call `setDePrizeRegistry` on this pay hook before the
first bet. To `0x082f682386aA835C384022526E30c766555a17cb`, data
`0x14c413ea000000000000000000000000342fc1ab7cacc71d13274d3979eae17cf8e93555`.
The deployer cannot send it. Registry and mint owners are still the deployer;
the Safe remains `pendingOwner`.

## Water Ice — Arbitrum prize 3 open (2026-12-11)

Broadcast 11 Dec 2026 from deployer `0x3c5e2fe76478E99d94D3ca8BfA5154907a52E011`
on the public Arbitrum One registry above, then registered and opened by the
executive Safe the same day. Spec: `ui/scripts/races/water-ice-public.json`.
Do not run it again. The spec records the mission and market. A second market
would take another 0.048 ETH.

Registry `count()` is 3 and `state(3)` is OPEN. Read from Arbitrum One on
11 Dec 2026. The app lists this prize at `/deprize/arb/3`.

| Slot | Value | Notes |
|---|---|---|
| question | `deprize:arbitrum:water-ice-public:v1` | |
| questionId | `0x6a8be0f572819e9fb75d91752563906b52032744b74755b652cfa75c399ce234` | Not stored on-chain |
| conditionId | `0x2075b29eb6d26837e281d57c0109cbcb9b23c0ea452a57fe7c2c5a1316ea6062` | Oracle = treasury `0xAF26a002d716508b7e375f1f620338442F5470c0`, 6 slots. Stored in the registry by `setCondition(3)`. Tx `0x618d2c9a…320946` |
| market | `0x8D3eB144e7A68A408e3b18484111F89be5e615A2` | `createLMSRWithTWAP`, fee `2e16`, funding 0.048 ETH, stage running. Owner = executive Safe. `marketOf(3)` on DePrizeMint returns this address. Tx `0xb52095b3…b5760`. Ownership `0xf8f2a248…726fa` |
| jbProjectId | `89` | missionId `2`. Tx `0xf0b27bef…6b6d1d8` |
| payHook | `0x25e933Cce14B952A97A72E1FE8261D9FD5af7efC` | Owner = executive Safe. `deprizeRegistry` is latched to the public registry |
| deprizeId | `3` | OPEN. Roster `[641, 642, 643, 644, 645, 24]` |
| seed | 0.048 ETH | 0.008 ETH × 6 |
| sunset | `1860088500` | 10 Dec 2028, 19:15:00 UTC |
| compliance signer | deployer | Unchanged. Shared with Touchdown and First Tracks. The batch did not call `setComplianceSigner` |

Register and open transaction
[`0xc290e3ed69d99c5e7e297f8aabcaf25639e6651123788b9c1a8ea2cb5faee7b3`](https://arbiscan.io/tx/0xc290e3ed69d99c5e7e297f8aabcaf25639e6651123788b9c1a8ea2cb5faee7b3),
Arbitrum block **532447955**, 11 Dec 2026, 19:24:44 UTC. It was executive Safe
nonce 65 (`safeTxHash` `0x39ead8c05612c9b565205c4d2a94f747e14700d8e7c788544d169b3fc85f755d`),
one MultiSend with five calls, and `open` was last:

1. `0x25e933Cce14B952A97A72E1FE8261D9FD5af7efC` `setDePrizeRegistry(0x5620749d0579ff08D0DD2389CF9040523DD7B8ea)`
2. `0x5620749d0579ff08D0DD2389CF9040523DD7B8ea` `register(89, [641, 642, 643, 644, 645, 24], 1860088500)`
3. `0x5620749d0579ff08D0DD2389CF9040523DD7B8ea` `setCondition(3, conditionId)`
4. `0x1D58652aC8dF5dDc762F0D2b531BA3f178f67765` `setMarket(3, market)`
5. `0x5620749d0579ff08D0DD2389CF9040523DD7B8ea` `open(3)`
