// Deploys the exact Arc Studio build of EnuguFun to NEXT_PUBLIC_NETWORK and records it under that key in deployments.json.
// Run: node --env-file=.env.local scripts/deploy.ts            (mainnet also needs --mainnet)
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createWalletClient, http, parseGwei, publicActions, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { NETWORK, chain } from '../src/lib/networks.ts'

if (NETWORK === 'mainnet' && !process.argv.includes('--mainnet')) throw new Error('Mainnet deploy spends real USDC: rerun with --mainnet')

const { abi, bytecode } = JSON.parse(readFileSync('contracts/abi/EnuguFun.json', 'utf8'))
const account = privateKeyToAccount(process.env.DEPLOYER_PRIVATE_KEY as Hex)
const client = createWalletClient({ account, chain, transport: http() }).extend(publicActions)

// Arc's protocol floor is 20 gwei; below it a transaction can sit pending forever.
const fees = await client.estimateFeesPerGas()
const floor = parseGwei('20')
const maxFeePerGas = fees.maxFeePerGas > floor ? fees.maxFeePerGas : floor

console.log(`Deploying EnuguFun to ${chain.name} from ${account.address}`)
const hash = await client.deployContract({ abi, bytecode, maxFeePerGas, maxPriorityFeePerGas: fees.maxPriorityFeePerGas })
const receipt = await client.waitForTransactionReceipt({ hash })
if (receipt.status !== 'success' || !receipt.contractAddress) throw new Error(`Deploy failed: ${hash}`)

const out = {
  chainId: chain.id,
  contract: receipt.contractAddress,
  deployTx: hash,
  deployBlock: Number(receipt.blockNumber),
  admin: account.address,
}
const all = existsSync('deployments.json') ? JSON.parse(readFileSync('deployments.json', 'utf8')) : {}
writeFileSync('deployments.json', JSON.stringify({ ...all, [NETWORK]: out }, null, 2) + '\n')
console.log(out, `\n${chain.blockExplorers.default.url}/address/${out.contract}`)
