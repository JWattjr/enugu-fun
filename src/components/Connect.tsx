'use client'
import { formatUnits } from 'viem'
import { useBalance, useConnect, useConnection, useConnectors, useDisconnect, useSwitchChain } from 'wagmi'
import { chain } from '@/lib/networks'

const button = 'inline-flex items-center gap-2 rounded-full bg-stone-900 px-4 py-2 text-sm font-medium text-amber-50 hover:bg-stone-700 disabled:opacity-50'

export function Connect() {
  const { address, chainId } = useConnection()
  const connectors = useConnectors()
  const { mutate: connect, isPending, error } = useConnect()
  const { mutate: disconnect } = useDisconnect()
  const { mutate: switchChain, isPending: switching } = useSwitchChain()
  const { data: balance } = useBalance({ address, chainId: chain.id })

  if (!address) {
    // Show the named wallets when any announced themselves; otherwise the generic injected one.
    const named = connectors.filter((c) => c.id !== 'injected')
    return (
      <div className="flex flex-wrap items-center justify-end gap-2">
        {(named.length ? named : connectors).map((c) => (
          <button key={c.uid} className={button} disabled={isPending} onClick={() => connect({ connector: c, chainId: chain.id })}>
            {c.icon && <img src={c.icon} alt="" className="h-4 w-4" />}
            Connect {c.id === 'injected' ? 'wallet' : c.name}
          </button>
        ))}
        {error && (
          <p role="alert" className="w-full text-right text-sm text-red-700">
            {/not found/i.test(error.message) ? 'No browser wallet found. Install MetaMask or Rabby.' : error.message.split('\n')[0]}
          </p>
        )}
      </div>
    )
  }

  if (chainId !== chain.id) {
    return (
      <button className={button} disabled={switching} onClick={() => switchChain({ chainId: chain.id })}>
        Switch to {chain.name}
      </button>
    )
  }

  return (
    <div className="flex items-center gap-3 text-sm">
      <span>{balance ? `${Number(formatUnits(balance.value, balance.decimals)).toFixed(2)} USDC` : '… USDC'}</span>
      <span className="font-mono" title={address}>
        {address.slice(0, 6)}…{address.slice(-4)}
      </span>
      <button className="underline hover:no-underline" onClick={() => disconnect()}>
        Disconnect
      </button>
    </div>
  )
}
