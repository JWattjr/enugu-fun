import type { Address } from 'viem'
import deployments from '../../deployments.json'
import { abi } from './abi'
import { NETWORK } from './networks'

type Stored = { blobId: string; objectId: string | null }
// What deploy.ts / Arc Studio and seed.ts recorded for this network.
type Deployment = {
  contract: Address
  deployBlock: number
  deployTx: string
  seed?: {
    venueId: number
    venueSuiAddress?: string
    kit: { quiltId: string; objectId: string | null; files: number }
    manifest: Stored
    offers: Record<string, Stored>
    txs: Record<string, string>
    demoBuyer?: string // recorded by e2e.ts: the wallet behind "See a real booking"
  }
}
export const deployment = (deployments as Record<string, Deployment | undefined>)[NETWORK]
export const contract = { address: deployment?.contract, abi } as const
