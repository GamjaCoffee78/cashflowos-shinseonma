'use client'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { SIZES, calc, noRefer, parcel, planLevel, priceFor, rate, shipPaid, unitCost, type Channel, type Costing as Data, type LineKind } from '@/lib/costing'
import Lock, { ask } from './Lock'
import s from './costing.module.css'

type Tab = 'compare' | 'costs' | 'fees' | 'shipping' | 'bulk'
const TABS: [Tab, string][] = [['compare', 'Compare'], ['costs', 'Product costs'], ['fees', 'Channel fees'], ['shipping', 'Shipping'], ['bulk', 'Bulk deals']]
const PARTS: LineKind[] = ['cost', 'pack', 'take', 'fee']

const rm = (n: number) => `${n < -0.004 ? '−' : ''}RM${Math.abs(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const less = (n: number) => n ? `−${rm(n)}` : rm(0)
// Margin with and without the referral voucher; null where it makes no difference.
function voucherBoth(d: Data, p: Data['products'][number], c: Channel, size: number, promo = 0) {
  const a = calc(d, p, c, size, promo), b = calc(d, p, noRefer(c), size, promo)
  return a && b && Math.abs(a.profit - b.profit) > 0.004
    ? `Margin with referral voucher ${(a.margin * 100).toFixed(1)}%, without ${(b.margin * 100).toFixed(1)}%` : null
}
const pct = (n: number) => `${Math.round(n * 100)}%`.replace('-', '−')

// A number box that lets you clear it and type "5." without fighting back.
function Num({ value, onChange, label, step = 0.01, max }: { value: number; onChange: (n: number) => void; label?: string; step?: number; max?: number }) {
  const [text, setText] = useState<string | null>(null)
  return (
    <input
      className={s.num} type="number" inputMode="decimal" min={0} max={max} step={step} aria-label={label}
      value={text ?? String(value)}
      onChange={e => {
        setText(e.target.value)
        const n = parseFloat(e.target.value)
        onChange(Number.isFinite(n) ? Math.min(Math.max(0, n), max ?? 1e8) : 0)
      }}
      onBlur={() => setText(null)}
    />
  )
}

export default function Costing({ initial, rev: firstRev, owner = true, left }: { initial: Data; rev: number; owner?: boolean; left?: number }) {
  const [until, setUntil] = useState(left ? { left } : null)
  const [gate, setGate] = useState<'open' | 'set' | null>(null)
  // Time is up: cover the figures. Edits stay in place behind the password.
  useEffect(() => {
    if (!until) return
    const t = setTimeout(() => setGate('open'), until.left)
    return () => clearTimeout(t)
  }, [until])
  const [saved, setSaved] = useState(initial)
  const [d, setD] = useState(initial)
  const [rev, setRev] = useState(firstRev)
  const [tab, setTab] = useState<Tab>('compare')
  const [show, setShow] = useState<'margin' | 'profit'>('margin')
  const [size, setSize] = useState(1)
  const [refer, setRefer] = useState(true) // for looking only, never saved
  const [tip, setTip] = useState<{ i: number; j: number; box: DOMRect } | null>(null)
  useEffect(() => {
    if (!tip) return
    const off = () => setTip(null)
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') off() }
    window.addEventListener('scroll', off, true)
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('scroll', off, true); window.removeEventListener('keydown', key) }
  }, [tip])
  const [promo, setPromo] = useState(0)
  const [sel, setSel] = useState<[string, string] | null>(null)
  const [deal, setDeal] = useState(0)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)

  const dirty = useMemo(() => JSON.stringify(d) !== JSON.stringify(saved), [d, saved])
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  // Every edit works on a copy, so "Undo changes" can always go back to `saved`.
  const edit = (fn: (x: Data) => void) => { const x = structuredClone(d); fn(x); setD(x); setNote(null) }

  async function save() {
    setBusy(true); setNote(null)
    const sent = d
    try {
      const r = await fetch('/api/costing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: sent, rev }) })
      const j = await r.json()
      if (j.ok) { setSaved(sent); setRev(j.rev); if (j.left) setUntil({ left: j.left }) }
      else if (j.locked) { setBusy(false); return setGate('open') }
      setNote({ ok: !!j.ok, text: j.message })
    } catch {
      setNote({ ok: false, text: 'Not saved. Check your internet connection, or sign in again, then press Save.' })
    }
    setBusy(false)
  }

  // One line per product and channel, for Excel. Names are quoted, and a leading
  // = + - @ is defused so a product name can never run as a formula.
  function download() {
    const q = (v: string | number) => typeof v === 'number' ? v.toFixed(4) : `"${v.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`
    const rows: (string | number)[][] = [['Product', 'Channel', 'Packs', 'Currency', 'Price per pack', 'Collected RM', 'Cost and fees RM', 'Profit RM', 'Margin %']]
    for (const p of d.products) for (const c of d.channels) for (const n of c.kind === 'online' ? SIZES : [1]) {
      const r = calc(d, p, c, n)
      if (r) rows.push([p.n, c.n, String(n), c.sgd ? 'SGD' : 'RM', c.price[p.k], r.collected, r.collected - r.profit, r.profit, r.margin * 100])
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }))
    a.download = 'okmaya-costing.csv'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  // Website orders where Okmaya helps pay the shipping, at the chosen size.
  const shipCols = d.channels.filter(c => c.shipFree)
  const shipAll = shipCols.flatMap(c => d.products.map(p => calc(d, p, c, size)).filter(r => r).map(r => shipPaid(d, c, r!.paid)))
  const shipHit = shipAll.filter(v => v > 0).length
  const view = refer ? d : { ...d, channels: d.channels.map(noRefer) }
  const cells = d.products.map(p => view.channels.map(c => calc(view, p, c, size)))
  // Website orders big enough to use the referral voucher, at the chosen size.
  const refCols = d.channels.filter(c => c.refer && c.refer.cost > 0)
  const refAll = refCols.flatMap(c => d.products.filter(p => calc(d, p, c, size)).map(p => voucherBoth(d, p, c, size) !== null))
  const refHit = refAll.filter(Boolean).length
  const all = cells.flat().filter(r => r !== null)
  const low = all.filter(r => rate(r.margin, d.target) !== 'ok').length
  // Start on the weakest price: it is the one worth looking at.
  let worst: [string, string] = [d.products[0]?.k, d.channels[0]?.k]
  let min = Infinity
  cells.forEach((row, i) => row.forEach((r, j) => { if (r && r.margin < min) { min = r.margin; worst = [d.products[i].k, d.channels[j].k] } }))
  const [pk, ck] = sel ?? worst
  const pi = Math.max(0, d.products.findIndex(p => p.k === pk))
  const ci = Math.max(0, d.channels.findIndex(c => c.k === ck))

  if (gate) return <div className={s.root}><Lock key={gate} mode={gate}
    note={gate === 'open' ? (dirty ? 'Costing locked itself. Your unsaved changes are still here.' : 'Costing is locked.') : 'The old password stops working straight away, for everyone.'}
    onDone={t => { setUntil({ left: t }); setGate(null) }} onCancel={gate === 'set' ? () => setGate(null) : undefined} /></div>

  return (
    <div className={s.root}>
      <div className={s.top}>
        <div className={s.tabs} role="group" aria-label="Costing sections">
          {TABS.map(([k, n]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{n}</button>)}
        </div>
        <div className={s.acts}>
        <button type="button" className="btn ghost" onClick={download}>Download for Excel</button>
        {until && owner ? <button type="button" className="btn ghost" onClick={() => setGate('set')}>Change password</button> : null}
        {until ? <button type="button" className="btn ghost" onClick={async () => { const r = await ask({ action: 'lock' }); if (r.ok) setGate('open'); else setNote({ ok: false, text: r.message ?? 'Could not lock it.' }) }}>Lock</button> : null}
        </div>
      </div>

      {dirty || note ? (
        <div className={s.save} role="status">
          <span className={note && !note.ok ? s.bad : undefined}>{note?.text ?? 'You have changes that are not saved yet.'}</span>
          {dirty ? <>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => { setD(saved); setNote(null) }}>Undo changes</button>
            <button type="button" className="btn" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
          </> : null}
        </div>
      ) : null}

      {tab === 'compare' ? <>
        <h2 className={s.h}>{low ? `${low} of ${all.length} prices are below your ${d.target}% target` : `Every price meets your ${d.target}% target`}</h2>
        <div className={s.bar}>
          <div><span>Show</span><div className={s.seg}>
            {(['margin', 'profit'] as const).map(v => <button key={v} type="button" aria-pressed={show === v} onClick={() => setShow(v)}>{v === 'margin' ? 'Margin %' : 'Profit RM'}</button>)}
          </div></div>
          <div><span>Packs per online order</span><div className={s.seg}>
            {SIZES.map(v => <button key={v} type="button" aria-pressed={size === v} onClick={() => setSize(v)}>{v}</button>)}
          </div></div>
          <label><span>Target margin %</span><Num value={d.target} step={1} max={90} onChange={v => edit(x => { x.target = v })} /></label>
        </div>
        {refCols.length ? <>
          <label className={s.tick}><input type="checkbox" checked={refer} onChange={e => { setRefer(e.target.checked); setTip(null) }} /> Customer uses the referral voucher</label>
          <p className={s.small}>{refHit
            ? `Tick or untick to compare. It changes ${refHit} of ${refAll.length} website prices at ${size === 1 ? '1 pack' : `${size} packs`}.${refHit < refAll.length ? ' The other orders are too small for the voucher.' : ''}`
            : `At ${size === 1 ? '1 pack' : `${size} packs`}, every website order is too small for the voucher. Choose more packs to compare.`}</p>
        </> : null}
        <p className="cap">Point at any number to see how it is worked out, or press it for the full details under the table.</p>
        {tip && cells[tip.i]?.[tip.j] ? <Working r={cells[tip.i][tip.j]!} c={d.channels[tip.j]} title={`${d.products[tip.i].n}, ${d.channels[tip.j].n}`} box={tip.box} both={voucherBoth(d, d.products[tip.i], d.channels[tip.j], size)} /> : null}
        <div className={s.scroll}>
          <table className={s.grid}>
            <thead><tr><th>Product</th>{d.channels.map(c => <th key={c.k}>{c.n}</th>)}</tr></thead>
            <tbody>
              {d.products.map((p, i) => <tr key={p.k}>
                <th scope="row">{p.n}</th>
                {d.channels.map((c, j) => {
                  const r = cells[i][j]
                  return <td key={c.k}>
                    <button type="button" className={r ? s[rate(r.margin, d.target)] : s.none} aria-pressed={i === pi && j === ci}
                      aria-label={`${p.n}, ${c.n}: ${r ? `${rm(r.profit)} profit, ${pct(r.margin)} margin` : 'no price'}`}
                      onPointerMove={e => { if (e.pointerType === 'mouse' && (tip?.i !== i || tip.j !== j)) setTip({ i, j, box: e.currentTarget.getBoundingClientRect() }) }}
                      onPointerLeave={() => setTip(null)}
                      onFocus={e => { if (e.currentTarget.matches(':focus-visible')) setTip({ i, j, box: e.currentTarget.getBoundingClientRect() }) }}
                      onBlur={() => setTip(null)}
                      onClick={() => { setSel([p.k, c.k]); setPromo(0) }}>
                      {r ? (show === 'margin' ? pct(r.margin) : rm(r.profit)) : '–'}
                    </button>
                  </td>
                })}
              </tr>)}
            </tbody>
          </table>
        </div>
        <p className={s.key}>
          <span><i className={s.ok} />At or above target</span><span><i className={s.near} />Up to 10 points below</span><span><i className={s.low} />More than 10 points below</span>
          <span>Margin = profit ÷ money you collect</span>
        </p>
        {shipAll.length ? <p className={s.tip}>{shipHit
          ? <><b>Shipping is included in {shipHit} of {shipAll.length} website prices.</b> {shipHit < shipAll.length ? 'The other orders are too small for Okmaya to pay any shipping, so changing it will not move those margins. Choose more packs per order to see the effect.' : ''}</>
          : <><b>Changing shipping will not move these margins yet.</b> At {size === 1 ? '1 pack' : `${size} packs`}, every website order is too small for Okmaya to pay any shipping. Choose more packs per order.</>}
          {size === 4 ? ' Packing for 4 packs is estimated from orders of 3 and 5.' : size > 5 ? ' Packing for more than 5 packs is estimated from smaller orders.' : ''}</p> : null}
        {d.products.length && d.channels.length ? <Detail d={view} both={voucherBoth(d, d.products[pi], d.channels[ci], size, promo)} pi={pi} ci={ci} size={size} promo={promo} setPromo={setPromo} setPrice={v => {
          const k = d.products[pi].k
          setSel([k, d.channels[ci].k])
          edit(x => { if (v > 0) x.channels[ci].price[k] = v; else delete x.channels[ci].price[k] })
        }} /> : null}
      </> : null}

      {tab === 'costs' ? <>
        <h2 className={s.h}>One cost list, used by every channel</h2>
        <p className="cap">RM per pack. Change a number once and every channel updates.</p>
        <div className={s.scroll}>
          <table className={s.costs}>
            <thead><tr><th>Product</th><th>Maker cost</th><th>Packaging</th><th>Freight</th><th>Retail tray</th><th>Cost</th><th>With supplies</th><th /></tr></thead>
            <tbody>
              {d.products.map((p, i) => <tr key={p.k}>
                <td><input className={s.name} aria-label="Product name" maxLength={80} value={p.n} onChange={e => edit(x => { x.products[i].n = e.target.value })} /></td>
                {([['make', 'maker cost'], ['pack', 'packaging'], ['ship', 'freight'], ['tray', 'retail tray']] as const).map(([k, n]) =>
                  <td key={k}><Num value={p[k]} label={`${p.n}, ${n}`} onChange={v => edit(x => { x.products[i][k] = v })} /></td>)}
                <td className={s.fig}>{rm(unitCost(d, p, false))}</td>
                <td className={s.fig}>{rm(unitCost(d, p, true))}</td>
                <td><button type="button" className="btn ghost" aria-label={`Remove ${p.n}`} onClick={() => edit(x => {
                  x.products.splice(i, 1)
                  x.channels.forEach(c => { delete c.price[p.k]; delete c.box?.by?.[p.k]; delete c.shipBy?.by?.[p.k] })
                })}>Remove</button></td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <div className={s.bar}>
          <button type="button" className="btn ghost" onClick={() => edit(x => { x.products.push({ k: `p${Date.now().toString(36)}`, n: 'New product', make: 0, pack: 0, ship: 0, tray: 0 }) })}>Add a product</button>
          <label><span>Supplies charge %</span><Num value={d.supplies} step={0.1} max={100} onChange={v => edit(x => { x.supplies = v })} /></label>
          <label><span>RM for 1 SGD</span><Num value={d.sgd} onChange={v => edit(x => { x.sgd = v })} /></label>
        </div>
        <p className="cap">The supplies charge is added for Shopee and the website only. To set a new product&apos;s prices, tap its boxes in Compare.</p>
      </> : null}

      {tab === 'fees' ? <>
        <h2 className={s.h}>Each channel&apos;s rules in one place</h2>
        <p className="cap">When Shopee or a shop changes a fee, edit it here once.</p>
        <div className={s.fees}>
          {d.channels.map((c, i) => c.kind === 'reseller' ? null : <Fees key={c.k} c={c} edit={fn => edit(x => fn(x.channels[i]))} />)}
        </div>
      </> : null}

      {tab === 'shipping' ? <Shipping d={d} edit={edit} /> : null}

      {tab === 'bulk' ? <Bulk d={d} i={Math.min(deal, d.deals.length - 1)} pick={setDeal} edit={edit} /> : null}
    </div>
  )
}

// The working for one box, floating beside it. Mouse and keyboard only: on a
// phone, pressing the box shows the same lines under the table.
function Working({ r, c, title, box, both }: { both: string | null; r: NonNullable<ReturnType<typeof calc>>; c: Channel; title: string; box: DOMRect }) {
  const ref = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ left: number; top: number } | null>(null)
  useLayoutEffect(() => {
    const me = ref.current!.getBoundingClientRect(), gap = 8, w = window.innerWidth, h = window.innerHeight
    const left = box.right + gap + me.width <= w ? box.right + gap : Math.max(gap, box.left - gap - me.width)
    setAt({ left, top: Math.max(gap, Math.min(box.top - 40, h - me.height - gap)) })
  }, [box, r])
  const row = (name: string, how: string, value: string, strong = false) =>
    <tr key={name} className={strong ? s.strong : undefined}><td>{name}</td><td>{how}</td><td>{value}</td></tr>
  const takes = r.lines.filter(l => l.kind === 'take'), rest = r.lines.filter(l => l.kind !== 'take')
  return <div ref={ref} role="tooltip" className={s.pop} style={at ? at : { left: 0, top: 0, visibility: 'hidden' }}>
    <b>{title}{r.qty > 1 ? `, ${r.qty} packs` : ''}</b>
    <table><tbody>
      {row(c.kind === 'retail' ? 'Shelf price' : 'Customer pays', r.price, rm(r.paid))}
      {takes.map(l => row(l.label, l.how, less(l.rm)))}
      {takes.length ? row('Money you collect', '', rm(r.collected), true) : null}
      {rest.map(l => row(l.label, l.how, less(l.rm)))}
      {row('Profit', `${r.collected.toFixed(2)} − ${(r.collected - r.profit).toFixed(2)}`, rm(r.profit), true)}
      {row('Margin', `${r.profit.toFixed(2)} ÷ ${r.collected.toFixed(2)}`, `${(r.margin * 100).toFixed(1)}%`, true)}
    </tbody></table>
    {both ? <p>{both}</p> : null}
  </div>
}

function Detail({ d, both, pi, ci, size, promo, setPromo, setPrice }: { d: Data; both: string | null; pi: number; ci: number; size: number; promo: number; setPromo: (n: number) => void; setPrice: (n: number) => void }) {
  const p = d.products[pi], c = d.channels[ci], cur = c.sgd ? 'S$' : 'RM'
  const r = calc(d, p, c, size, promo)
  const need = useMemo(() => priceFor(d, p, c, size, promo, d.target), [d, p, c, size, promo])
  const part = (k: LineKind) => r?.lines.filter(l => l.kind === k).reduce((t, l) => t + l.rm, 0) ?? 0
  const width = r ? PARTS.reduce((t, k) => t + part(k), Math.max(0, r.profit)) : 1
  const line = (l: NonNullable<typeof r>['lines'][number]) =>
    <div key={l.label}><dt><i className={s[l.kind]} />{l.label}<small>{l.how}</small></dt><dd>{less(l.rm)}</dd></div>
  const each = r ? r.profit / r.qty : 0
  return (
    <div className={s.detail}>
      <div>
        <h3>{p.n} on {c.n}{r && r.qty > 1 ? `, ${r.qty} packs` : ''}</h3>
        {r ? <>
          <div className={`${s.big} ${r.profit < 0 ? s.bad : ''}`}>{rm(r.profit)}</div>
          <p>{r.profit < 0 ? 'loss' : 'profit'}, {pct(r.margin)} margin{r.qty > 1 ? `, ${rm(each)} a pack` : ''}</p>
          {both ? <p><b>{both}</b></p> : null}
          <div className={s.split} aria-hidden="true">
            {PARTS.map(k => <i key={k} className={s[k]} style={{ width: `${(part(k) / width) * 100}%` }} />)}
            <i className={s.profit} style={{ width: `${(Math.max(0, r.profit) / width) * 100}%` }} />
          </div>
          <dl>
            <div><dt><b>{c.kind === 'retail' ? 'Shelf price' : 'Customer pays'}</b><small>{r.price}</small></dt><dd>{rm(r.paid)}</dd></div>
            {r.lines.filter(l => l.kind === 'take').map(line)}
            <div><dt><b>Money you collect</b><small>{r.lines.some(l => l.kind === 'take') ? `${r.paid.toFixed(2)} − ${part('take').toFixed(2)}` : 'Same as above'}</small></dt><dd>{rm(r.collected)}</dd></div>
            {r.lines.filter(l => l.kind !== 'take').map(line)}
            <div><dt><i className={s.profit} /><b>Profit</b><small>{r.collected.toFixed(2)} − {(r.collected - r.profit).toFixed(2)} (all fees and costs)</small></dt><dd>{rm(r.profit)}</dd></div>
            <div><dt><b>Margin</b><small>{r.profit.toFixed(2)} ÷ {r.collected.toFixed(2)}</small></dt><dd>{(r.margin * 100).toFixed(1)}%</dd></div>
          </dl>
          <ul className={s.notes}>
            <li>Product cost = (maker{p.pack ? ' + packaging' : ''}{p.ship ? ' + freight' : ''}){c.supplies ? ` × ${(1 + d.supplies / 100).toFixed(3)} for the ${d.supplies}% supplies charge` : ''}{r.qty > 1 ? ` × ${r.qty} packs` : ''}</li>
            {c.fees.some(f => f.tax) ? <li>× {(1 + (c.fees.find(f => f.tax)!.tax ?? 0) / 100).toFixed(2)} on a fee adds {c.fees.find(f => f.tax)!.tax}% SST</li> : null}
            {c.sgd ? <li>× {d.sgd.toFixed(2)} turns SGD into RM</li> : null}
          </ul>
        </> : <p>Not sold here yet. Type a price to see what you would earn.</p>}
      </div>
      <div>
        <h3>Try a price</h3>
        <div className={s.bar}>
          <label><span>{c.kind === 'reseller' ? 'Price to reseller' : 'Price per pack'} ({c.sgd ? 'SGD' : 'RM'})</span><Num key={p.k + c.k} value={c.price[p.k] ?? 0} step={0.1} onChange={setPrice} /></label>
          <label><span>Promo discount %</span><Num key={`promo${p.k}${c.k}`} value={promo} step={1} max={90} onChange={setPromo} /></label>
        </div>
        <p className={s.small}>A new price is kept only when you press Save. The promo is just for trying.</p>
        <div className={s.ans}>
          {need ? <>
            <p>Lowest price for a {d.target}% margin</p>
            <div className={s.big}>{cur}{need.toFixed(2)}</div>
            <button type="button" className="btn ghost" onClick={() => setPrice(need)}>Use this price</button>
          </> : <p>No price reaches {d.target}% with these fees.</p>}
        </div>
        {c.monthly && r && each > 0 ? <div className={s.ans}>
          <p>{c.n} also costs {rm(c.monthly.cost)} a month to run, for up to {c.monthly.orders} orders from everywhere. At this profit you need <b>{Math.ceil(c.monthly.cost / each).toLocaleString('en-MY')} packs a month</b> to cover it.</p>
        </div> : null}
      </div>
    </div>
  )
}

function Fees({ c, edit }: { c: Channel; edit: (fn: (c: Channel) => void) => void }) {
  const row = (label: string, value: number, set: (c: Channel, v: number) => void, step = 0.1, max?: number) =>
    <label key={label}><span>{label}</span><Num value={value} step={step} max={max} onChange={v => edit(x => set(x, v))} /></label>
  const cur = c.sgd ? 'SGD' : 'RM'
  return (
    <section>
      <h3>{c.n}</h3>
      {c.keep !== undefined ? row('Shop keeps %', c.keep, (x, v) => { x.keep = v }, 0.1, 100) : null}
      {c.fees.map((f, i) => row(`${f.n} %${f.onShelf ? ' of shelf price' : ''}${f.tax ? ` (+${f.tax}% SST)` : ''}`, f.pct, (x, v) => { x.fees[i].pct = v }, 0.1, 100))}
      {c.fees.map((f, i) => f.flat !== undefined ? row(`${f.n}, plus per order ${cur}`, f.flat, (x, v) => { x.fees[i].flat = v }) : null)}
      {c.vouchers?.map((v, i) => row(`Voucher on orders from ${cur}${v.from}`, v.off, (x, n) => { x.vouchers![i].off = n }))}
      {c.shipFree ? row(`Free shipping from ${cur}${c.shipFree.from}, costs you`, c.shipFree.cost, (x, v) => { x.shipFree!.cost = v }) : null}
      {c.refer ? row(`Referral voucher from ${cur}${c.refer.from}`, c.refer.cost, (x, v) => { x.refer!.cost = v }) : null}
      {c.monthly ? row('Running cost a month RM', c.monthly.cost, (x, v) => { x.monthly!.cost = v }) : null}
    </section>
  )
}

function Shipping({ d, edit }: { d: Data; edit: (fn: (x: Data) => void) => void }) {
  const h = d.shipping
  const free = d.channels.filter(c => c.shipFree)
  return <>
    {free.length ? <>
      <h2 className={s.h}>What Okmaya pays on website orders</h2>
      <div className={s.scroll}><table className={s.costs} style={{ minWidth: 520, maxWidth: 760 }}>
        <thead><tr><th>Orders to</th><th>From order total</th><th>Okmaya pays</th><th>SST</th><th>Total with SST</th></tr></thead>
        <tbody>{free.map(c => {
          const i = d.channels.indexOf(c), f = c.shipFree!, pl = h?.plan
          const off = !!pl?.use && pl.channel === c.k
          const back = (x: Data) => { if (off) x.shipping!.plan!.use = false }
          return <tr key={c.k}><td><b>{c.n}</b></td>
            <td><Num value={f.from} step={1} label={`${c.n}, from order total`} onChange={v => edit(x => { x.channels[i].shipFree!.from = v; back(x) })} /></td>
            <td><Num value={f.cost} step={0.1} label={`${c.n}, Okmaya pays`} onChange={v => edit(x => { x.channels[i].shipFree!.cost = v; back(x) })} /></td>
            <td>{off ? '–' : `${rm(f.cost * f.tax / 100)} (${f.tax}%)`}</td>
            <td className={s.fig}>{off ? 'Using the levels below' : rm(f.cost * (1 + f.tax / 100))}</td></tr>
        })}</tbody>
      </table></div>
      <p className="cap">In RM. Below the order total, the customer pays the shipping. These amounts are used in Compare.</p>
    </> : null}
    {h?.plan ? <Levels d={d} edit={edit} /> : null}
    {h ? <>
      <h2 className={s.h}>{h.courier} rates</h2>
      <p className="cap">{h.asOf}. RM per parcel, sent from West Malaysia. This table is for looking up; it does not change the profits.<br />Total = price + fuel (per kg), then {h.sst}% SST on both.</p>
      <div className={s.scroll}><table className={`${s.costs} ${s.rates}`} style={{ minWidth: 860, maxWidth: 1100 }}>
        <thead>
          <tr><th rowSpan={2}>Weight up to</th><th colSpan={h.fuelWest ? 5 : 4}>To West Malaysia</th><th colSpan={h.fuelEast ? 4 : 3}>To East Malaysia</th></tr>
          <tr><th>Price</th>{h.fuelWest ? <th>Fuel</th> : null}<th>SST {h.sst}%</th><th>You pay in total</th><th>In your cost sheet</th><th>Price</th>{h.fuelEast ? <th>Fuel</th> : null}<th>SST {h.sst}%</th><th>You pay in total</th></tr>
        </thead>
        <tbody>{h.rows.map((r, i) => <tr key={r.kg}>
          <td><b>{r.kg} kg</b></td>
          <td><Num value={r.west} step={0.1} label={`${r.kg} kg to West Malaysia`} onChange={v => edit(x => { x.shipping!.rows[i].west = v })} /></td>
          {h.fuelWest ? <td>{rm(h.fuelWest * r.kg)}</td> : null}
          <td>{rm((r.west + h.fuelWest * r.kg) * h.sst / 100)}</td>
          <td className={s.fig}>{rm(parcel(h, r.kg, 'west', r.west))}</td>
          <td>{r.sheet === undefined ? '–' : rm(r.sheet * (1 + h.sst / 100))}</td>
          <td><Num value={r.east} step={0.1} label={`${r.kg} kg to East Malaysia`} onChange={v => edit(x => { x.shipping!.rows[i].east = v })} /></td>
          {h.fuelEast ? <td>{rm(h.fuelEast * r.kg)}</td> : null}
          <td>{rm((r.east + h.fuelEast * r.kg) * h.sst / 100)}</td>
          <td className={s.fig}>{rm(parcel(h, r.kg, 'east', r.east))}</td>
        </tr>)}</tbody>
      </table></div>
      <div className={s.bar}>
        <label><span>Fuel per kg, West (RM)</span><Num value={h.fuelWest} onChange={v => edit(x => { x.shipping!.fuelWest = v })} /></label>
        <label><span>Fuel per kg, East (RM)</span><Num value={h.fuelEast} onChange={v => edit(x => { x.shipping!.fuelEast = v })} /></label>
        <label><span>SST %</span><Num value={h.sst} step={1} max={100} onChange={v => edit(x => { x.shipping!.sst = v })} /></label>
      </div>
      <ul className={s.notes}>{h.notes.map(t => <li key={t}>{t}</li>)}</ul>
    </> : null}
  </>
}

function Levels({ d, edit }: { d: Data; edit: (fn: (x: Data) => void) => void }) {
  const p = d.shipping!.plan!
  const set = (fn: (x: NonNullable<NonNullable<Data['shipping']>['plan']>) => void) => edit(x => fn(x.shipping!.plan!))
  const refer = d.channels.find(c => c.k === p.channel)?.refer
  return <>
    <h2 className={s.h}>Suggested levels for East Malaysia</h2>
    <p className="cap">A plan to try. It is not on your website. Amounts are the total taken off shipping, with SST.<br />Customer pays = courier total − what Okmaya pays.</p>
    <label className={s.tick}><input type="checkbox" checked={!!p.use} onChange={e => { const v = e.target.checked; set(x => { x.use = v }) }} /> Use these levels in Compare, instead of the East Malaysia row above</label>
    <div className={s.scroll}><table className={`${s.costs} ${s.rates}`} style={{ minWidth: 1040, maxWidth: 1200 }}>
      <thead><tr><th>Order from (RM)</th><th>Okmaya pays (RM)</th><th>Your margin</th><th>Most you can pay for {p.target}%</th><th>Average parcel</th><th>Courier price</th><th>Fuel</th><th>SST {d.shipping!.sst}%</th><th>Courier total</th><th>Customer pays</th></tr></thead>
      <tbody>{p.levels.map((l, i) => {
        const r = planLevel(d, l.from, l.pay), ok = Math.round(r.margin * 100) >= p.target
        return <tr key={i}>
          <td><Num value={l.from} step={10} label={`Level ${i + 1}, order from`} onChange={v => set(x => { x.levels[i].from = v; x.use = true })} /></td>
          <td><Num value={l.pay} step={0.5} label={`Level ${i + 1}, Okmaya pays`} onChange={v => set(x => { x.levels[i].pay = v; x.use = true })} /></td>
          <td className={s.fig}>{Math.round(r.margin * 100)}%{ok ? '' : ', below target'}</td>
          <td>{rm(r.most)}</td>
          <td>{r.kg.toFixed(1)} kg{r.bill ? `, charged as ${r.bill.kg} kg` : ''}</td>
          {r.bill ? <><td>{rm(r.bill.price)}</td><td>{rm(r.bill.fuel)}</td><td>{rm(r.bill.sst)}</td><td className={s.fig}>{rm(r.courier!)}</td></> : <td colSpan={4}>No rate</td>}
          <td>{r.customer === null ? 'No rate' : rm(r.customer)}</td>
        </tr>
      })}</tbody>
    </table></div>
    <div className={s.bar}>
      <label><span>Target margin %</span><Num value={p.target} step={1} max={100} onChange={v => set(x => { x.target = v })} /></label>
      <label><span>Product cost, % of order</span><Num value={p.costPct} step={0.1} max={100} onChange={v => set(x => { x.costPct = v })} /></label>
      <label><span>Weight per RM1 (g)</span><Num value={p.gramsPerRm} step={0.1} onChange={v => set(x => { x.gramsPerRm = v })} /></label>
      <label><span>Packing per parcel (RM)</span><Num value={p.pack} step={0.05} onChange={v => set(x => { x.pack = v })} /></label>
    </div>
    {refer ? <label className={s.tick}><input type="checkbox" checked={p.voucher} onChange={e => { const v = e.target.checked; set(x => { x.voucher = v }) }} /> Customer uses the {rm(refer.cost)} referral voucher</label> : null}
  </>
}

function Bulk({ d, i, pick, edit }: { d: Data; i: number; pick: (i: number) => void; edit: (fn: (x: Data) => void) => void }) {
  const b = d.deals[i]
  const packs = b && b.pack > 0 ? b.kg / b.pack : 0
  const profit = b ? (b.price - b.cost) * packs : 0
  const add = () => { edit(x => { x.deals.push({ n: 'New deal', kg: 0, pack: b?.pack || 1, price: 0, cost: 0 }) }); pick(d.deals.length) }
  return <>
    <h2 className={s.h}>Bulk deal calculator</h2>
    <p className="cap">For kitchen service orders sold by weight.</p>
    <div className={s.bar}>
      {d.deals.length ? <label><span>Deal</span><select className={s.name} value={i} onChange={e => pick(Number(e.target.value))}>{d.deals.map((x, j) => <option key={j} value={j}>{x.n}</option>)}</select></label> : null}
      <button type="button" className="btn ghost" onClick={add}>Add a deal</button>
      {b ? <button type="button" className="btn ghost" onClick={() => { edit(x => { x.deals.splice(i, 1) }); pick(0) }}>Remove this deal</button> : null}
    </div>
    {b ? <div className={s.detail}>
      <div className={s.form} key={i}>
        <label><span>Deal name</span><input className={s.name} maxLength={80} value={b.n} onChange={e => edit(x => { x.deals[i].n = e.target.value })} /></label>
        {([['kg', 'Total weight (kg)', 1], ['pack', 'Pack size (kg)', 0.01], ['price', 'Selling price per pack (RM)', 0.1], ['cost', 'Cost per pack (RM)', 0.1]] as const).map(([k, n, step]) =>
          <label key={k}><span>{n}</span><Num value={b[k]} step={step} onChange={v => edit(x => { x.deals[i][k] = v })} /></label>)}
      </div>
      <div>
        <p>Total profit</p>
        <div className={`${s.big} ${profit < 0 ? s.bad : ''}`}>{rm(profit)}</div>
        <p>{b.price ? pct((b.price - b.cost) / b.price) : '0%'} margin, {rm(b.price - b.cost)} a pack</p>
        <dl>
          <dt>Packs</dt><dd>{packs.toLocaleString('en-MY', { maximumFractionDigits: 1 })}</dd>
          <dt>Invoice total</dt><dd>{rm(packs * b.price)}</dd>
          <dt>Cost total</dt><dd>{rm(packs * b.cost)}</dd>
          <dt>Price for your {d.target}% target</dt><dd>{rm(b.cost / (1 - d.target / 100))}</dd>
        </dl>
      </div>
    </div> : null}
  </>
}
