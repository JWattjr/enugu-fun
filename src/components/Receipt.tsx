import type { Receipt as ReceiptDoc } from '@/app/api/receipt/route'
import { links } from '@/lib/networks'

const link = 'underline decoration-amber-900/40 underline-offset-2 hover:decoration-amber-900'
const usd = (n: number) => `$${n < 0.01 ? n.toPrecision(2) : n.toFixed(2)}`

// A receipt stored on Walrus and anchored on Arc. settledMs is only known in the browser that paid.
export function ReceiptView({ receipt, receiptBlobId, anchorTx, settledMs }: { receipt: ReceiptDoc | null; receiptBlobId: string; anchorTx: string | null; settledMs?: number }) {
  return (
    <div className="rounded-xl border-2 border-amber-950 bg-white/80 p-3 text-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-amber-900">Receipt {receipt?.receiptNo}</p>
      {receipt && (
        <>
          <p className="font-bold">
            {receipt.activity} · {receipt.option}
          </p>
          <p>
            {receipt.amount} <span className="text-xs text-amber-900">(demo)</span>
          </p>
          <p className="font-semibold">
            {settledMs !== undefined && `Settled in ${(settledMs / 1000).toFixed(1)} s, `}fee {usd(receipt.feeUsd)}
          </p>
        </>
      )}
      <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
        {receipt && (
          <li>
            <a className={link} href={links.tx(receipt.txHash)} target="_blank" rel="noreferrer">
              Payment on Arc
            </a>
          </li>
        )}
        <li>
          <a className={link} href={links.blob(receiptBlobId)} target="_blank" rel="noreferrer">
            Receipt on Walrus
          </a>
        </li>
        {anchorTx && (
          <li>
            <a className={link} href={links.tx(anchorTx)} target="_blank" rel="noreferrer">
              Anchored on Arc
            </a>
          </li>
        )}
      </ul>
    </div>
  )
}
