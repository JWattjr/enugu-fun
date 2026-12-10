# EnuguFun contract

One `EnuguFun` contract serves many venues. It holds USDC payments, tickets and pointers (32-byte Walrus blob IDs) to public venue data. Written, tested (77/77), audited and deployed to Arc testnet by [Arc Studio](https://studio.arc.io) from [arc-studio-prompt.md](arc-studio-prompt.md).

- Solidity 0.8.28, optimizer on (200 runs), EVM `cancun`
- `abi/EnuguFun.json`: ABI and creation bytecode of the deployed build
- `broadcast/`: Foundry's record of the testnet deploy
- Arc testnet: [`0x7a390De35fE8450878CD9989890448Fd4DD728F2`](https://explorer.testnet.arc.io/address/0x7a390De35fE8450878CD9989890448Fd4DD728F2) (source verified)

## Development

From this folder, with [Foundry](https://getfoundry.sh):

```
forge install foundry-rs/forge-std --no-git
forge test
```

Redeploy the identical build (no Foundry needed), from the repo root:

```
node --env-file=.env.local scripts/deploy.ts
```

Or with Foundry:

```
forge script contracts/script/DeployEnuguFun.s.sol:DeployEnuguFun --rpc-url "$RPC_URL" --broadcast --with-gas-price 30gwei --priority-gas-price 1gwei
```

`DEPLOYER_PRIVATE_KEY` signs the deploy and becomes admin.
