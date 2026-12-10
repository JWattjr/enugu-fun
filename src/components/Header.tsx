import Link from 'next/link'
import { contract } from '@/lib/contract'
import { links, NETWORK } from '@/lib/networks'
import { Connect } from './Connect'

const nav = 'text-sm font-semibold underline decoration-amber-900/40 underline-offset-4 hover:decoration-amber-900'
const ring = 'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300'

export function Header() {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
      <div>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <Link href="/" className={`text-xl font-bold ${ring}`}>
            Enugu.fun
          </Link>
          {contract.address && (
            <a
              href={links.address(contract.address)}
              target="_blank"
              rel="noreferrer"
              title="The EnuguFun contract on the Arc explorer"
              className={`inline-flex items-center gap-1.5 rounded-full border border-amber-950/30 px-2 py-0.5 font-mono text-[11px] uppercase tracking-wide text-amber-900 hover:border-amber-950 ${ring}`}
            >
              <span aria-hidden className="size-1.5 rounded-full bg-emerald-600" />
              Live on Arc {NETWORK}
            </a>
          )}
        </div>
        <p className="text-sm text-amber-900">Everything you see is stored on Walrus. Everything you pay moves on Arc.</p>
      </div>
      <nav className="flex items-center gap-3">
        <Link href="/how" className={nav}>
          How it works
        </Link>
        <Link href="/tickets" className={nav}>
          My tickets
        </Link>
        <Connect />
      </nav>
    </header>
  )
}
