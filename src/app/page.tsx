import { Connect } from '@/components/Connect'

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-4 px-4 py-3">
        <div>
          <h1 className="text-xl font-bold">Enugu.fun</h1>
          <p className="text-sm text-amber-900">Everything you see is stored on Walrus. Everything you pay moves on Arc.</p>
        </div>
        <Connect />
      </header>
    </main>
  )
}
