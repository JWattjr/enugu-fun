import type { Address } from 'viem'
import deployments from '../../deployments.json'
import { abi } from './abi'
import { NETWORK } from './networks'

type Deployment = { contract: Address; deployBlock: number; seed?: { venueId: number } }
export const deployment = (deployments as Record<string, Deployment | undefined>)[NETWORK]
export const contract = { address: deployment?.contract, abi } as const
