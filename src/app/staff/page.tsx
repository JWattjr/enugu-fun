'use client'
import { type FormEvent, useEffect, useState } from 'react'
import { usePublicClient } from 'wagmi'
import { Header } from '@/components/Header'
import { contract } from '@/lib/contract'
import { chain, links } from '@/lib/networks'
import { loadTicket, STATUS, short, type TicketRow } from '@/lib/tickets'

const KEY = 'enugu:staff-code'
const link = 'underline decoration-amber-900/40 underline-offset-2 hover:decoration-amber-900'
const ring = 'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300'
const btn = `rounded-full border-2 border-amber-950 bg-amber-400 px-4 py-1.5 text-sm font-semibold shadow-[0_3px_0_#451a03] hover:bg-amber-300 disabled:opacity-60 ${ring}`
const input = `mt-1 block w-full rounded-xl border-2 border-amber-950 bg-white px-3 py-1.5 text-base font-normal ${ring}`

// Staff check-in. Look a ticket up by number, compare its wallet with the visitor's My tickets page, then
// check it in: /api/redeem sends redeem on Arc with the venue's operator key. The staff code stays in
// this browser tab only.
// ponytail: staff match the wallet by eye; a signed QR pass on My tickets is the upgrade.
export default function Staff() {
  const client = usePublicClient({ chainId: chain.id })
  const [code, setCode] = useState('')
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    const c = sessionStorage.getItem(KEY)
    if (c) {
      setCode(c)
      setSaved(true)
    }
  }, [])
  const [num, setNum] = useState('')
  const [ticket, setTicket] = useState<TicketRow | null>(null)
  const [busy, setBusy] = useState<'look' | 'in' | null>(null)
  const [note, setNote] = useState<{ ok: boolean; text: string; tx?: string | null } | null>(null)
  const forget = () => {
    sessionStorage.removeItem(KEY)
    setSaved(false)
    setCode('')
  }

  async function lookUp(e: FormEvent) {
    e.preventDefault()
    if (!client || !contract.address || !/^\d+$/.test(num)) return
    setBusy('look')
    setNote(null)
    setTicket(null)
    try {
      const t = await loadTicket(client, BigInt(num))
      if (t.status) setTicket(t)
      else setNote({ ok: false, text: `There is no ticket #${num}.` })
    } catch (err) {
      setNote({ ok: false, text: (err as Error).message.split('\n')[0] })
    }
    setBusy(null)
  }

  async function checkIn() {
    if (!ticket || !client) return
    setBusy('in')
    setNote(null)
    try {
      const res = await fetch('/api/redeem', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ticketId: ticket.id, staffCode: code }) })
      const body = await res.json()
      if (res.status === 401) forget()
      if (!res.ok) throw new Error(body.error)
      sessionStorage.setItem(KEY, code)
      setSaved(true)
      setNote({ ok: true, text: body.already ? `Ticket #${ticket.id} was already checked in.` : `Ticket #${ticket.id} is checked in.`, tx: body.tx })
      setTicket(await loadTicket(client, BigInt(ticket.id)))
    } catch (err) {
      setNote({ ok: false, text: (err as Error).message })
    }
    setBusy(null)
  }

  return (
    <main className="flex flex-1 flex-col">
      <Header />
      <div className="mx-auto w-full max-w-md flex-1 px-4 pb-8">
        <h1 className="mb-1 text-2xl font-bold">Staff check-in</h1>
        <p className="mb-4 text-sm text-amber-900">Checking a ticket in marks it used on Arc. Its owner can then leave a verified-visit review.</p>
        {saved ? (
          <p className="mb-3 text-sm">
            Staff code saved in this tab.{' '}
            <button type="button" className={`${link} ${ring}`} onClick={forget}>
              Change
            </button>
          </p>
        ) : (
          <label className="mb-3 block text-sm font-semibold">
            Staff code
            <input type="password" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} className={input} />
          </label>
        )}
        <form onSubmit={lookUp} className="flex items-end gap-2">
          <label className="flex-1 text-sm font-semibold">
            Ticket number
            <input inputMode="numeric" pattern="[0-9]*" required value={num} onChange={(e) => setNum(e.target.value.trim())} className={input} />
          </label>
          <button className={btn} disabled={busy !== null}>
            {busy === 'look' ? 'Looking…' : 'Look up'}
          </button>
        </form>
        {ticket && (
          <section aria-label={`Ticket ${ticket.id}`} className="mt-4 rounded-2xl border-2 border-amber-950 bg-amber-50 p-4 shadow-[0_3px_0_#451a03]">
            <p className="font-bold">
              Ticket #{ticket.id}: {ticket.activity}
              {ticket.option && ` · ${ticket.option}`}
            </p>
            <p className="text-sm">
              {ticket.amount} USDC · <span className="font-semibold">{STATUS[ticket.status]}</span>
            </p>
            <p className="mt-1 text-sm">
              Wallet <span className="font-mono font-semibold">{short(ticket.owner)}</span>: check it matches the visitor’s My tickets page.
            </p>
            {ticket.receiptBlobId && (
              <a className={`${link} text-sm`} href={links.blob(ticket.receiptBlobId)} target="_blank" rel="noreferrer">
                Receipt on Walrus
              </a>
            )}
            {ticket.status === 1 && (
              <button type="button" className={`${btn} mt-3 block`} disabled={busy !== null || !code} onClick={checkIn}>
                {busy === 'in' ? 'Checking in on Arc…' : 'Check in'}
              </button>
            )}
          </section>
        )}
        {note && (
          <p role={note.ok ? 'status' : 'alert'} className={`mt-3 text-sm ${note.ok ? '' : 'text-red-800'}`}>
            {note.text}{' '}
            {note.tx && (
              <a className={link} href={links.tx(note.tx)} target="_blank" rel="noreferrer">
                Check-in on Arc
              </a>
            )}
          </p>
        )}
      </div>
    </main>
  )
}
