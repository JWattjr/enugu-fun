// Server-side Arc access for API routes. The operator key is a server-only env var (no NEXT_PUBLIC_
// prefix), so it is never bundled into client code even if this module were imported there.
import { createPublicClient, createWalletClient, fallback, type Hex, http, parseGwei } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { chain } from './networks'

// Every official Arc endpoint, tried in order.
const transport = fallback(chain.rpcUrls.default.http.map((url) => http(url)))
export const publicClient = createPublicClient({ chain, transport })

export function operatorClient() {
  const key = process.env.OPERATOR_PRIVATE_KEY
  if (!key) throw new Error('OPERATOR_PRIVATE_KEY is not set')
  return createWalletClient({ account: privateKeyToAccount(key as Hex), chain, transport })
}

// Arc's protocol floor is 20 gwei; below it a transaction can sit pending forever.
const floor = parseGwei('20')
export async function fees() {
  const f = await publicClient.estimateFeesPerGas()
  return { maxFeePerGas: f.maxFeePerGas > floor ? f.maxFeePerGas : floor, maxPriorityFeePerGas: f.maxPriorityFeePerGas }
}
