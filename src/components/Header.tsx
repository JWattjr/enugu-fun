import Link from 'next/link'
import { Connect } from './Connect'

export function Header() {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
      <div>
        <Link href="/" className="text-xl font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300">
          Enugu.fun
        </Link>
        <p className="text-sm text-amber-900">Everything you see is stored on Walrus. Everything you pay moves on Arc.</p>
      </div>
      <nav className="flex items-center gap-3">
        <Link href="/tickets" className="text-sm font-semibold underline decoration-amber-900/40 underline-offset-4 hover:decoration-amber-900">
          My tickets
        </Link>
        <Connect />
      </nav>
    </header>
  )
}
