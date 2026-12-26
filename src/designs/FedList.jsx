import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { newLabelOf } from '../fold.js'
import { portalHost } from '../portalHost.js'
import { XeplrTable } from '@xeplr/ui-table'
import { boxStyle, fieldStyle } from './styles.js'
import { rangePresets, customRange, isDay } from '../listRange.js'
import { BADGE_TONES } from '../buttons.js'
import { Icon } from './icons.jsx'
import { Steps, RowMenu } from './listExtras.jsx'
import { RunButton } from './ButtonsView.jsx'
import { pickOf, picksOf, rowMenuButton, progressOf, stepRowsOf, cellsOf, cellButtonOf } from '../listRows.js'
import { COLUMN_ICONS } from '../buttons.js'

// A LIST WHOSE ROWS A FUNCTION WORKS OUT (rowsFrom) — live, in @xeplr/ui-table.
//
// Everything it shows is TEXT THE SERVER WROTE: a column sorts by its `field`
// and shows its `text` field, so "Today, 4:00 pm" or "2d 3h" is said once, by
// the app that knows its time zone and its words, and reads the same in any
// renderer. What this file draws is only how: a second line, badges, the
// pictures, an activity line with its hover box.
//
// Above the rows: a date range and KPI cards (a dashboard), then the search
// box and the filter chips, each card and chip with the count the function
// gave it. A card is a filter too: a click shows its rows, another lets go.
//
// The rows are a table, or (layout "cards") a card each: the first column is
// the heading, an "items" column the pictures — large, to be recognised at a
// glance — and every other column a line under its label.
// Presentation only — the query, the rows and what a click does arrive as props.

const OPEN_DELAY_MS = 250
const CLOSE_DELAY_MS = 200
const BOX_WIDTH = 380
// A box drawing a journey (detailsAs "steps"): about seven steps across, for placing it.
const STEPS_BOX_WIDTH = 760
const BOX_MAX_HEIGHT = 360
const MIN_BELOW = 200

// openId: the row open beside the list (openIn 'side'), marked as open.
export default function FedList({ node, list, query, onOpen, onNew, rowDetails, recordKey = 'id', extraActions = [], rowPanel, openId = null }) {
  // A row's "…" entry that runs a function: the row and the button, while it is asked or pressed.
  const [running, setRunning] = useState(null)
  const p = node.props || {}
  const columns = Array.isArray(p.columns) ? p.columns : []
  const rows = list.rows || []
  const counts = list.counts || {}
  const chips = Array.isArray(p.filters) ? p.filters : []
  const active = query.filter || (chips[0] && chips[0].key) || ''
  const pageSize = p.pageSize || 10
  const style = { ...fieldStyle(p.style), ...boxStyle(p.style) }

  // The search box shows what is typed at once; the controller asks after a pause.
  const [typed, setTyped] = useState(query.q)
  useEffect(() => { setTyped(query.q) }, [query.q])

  const open = p.rowOpen || (p.actions || []).includes('edit') ? onOpen : null

  const rowActions = []
  if ((p.actions || []).includes('edit')) rowActions.push({ key: 'edit', label: 'Edit', onClick: (row) => onOpen(row) })
  extraActions.forEach((a, i) => rowActions.push({ key: 'extra-' + i + '-' + a.label, label: a.label, variant: a.variant, onClick: (row) => a.onClick(row) }))

  // A "cells" column: a press on a cell runs the row's button (cellRun) with the cell's key — no dialog.
  const cellPressFor = (c) => {
    const b = cellButtonOf(p, c)
    if (!b || !rowPanel) return null
    return (row, key) => rowPanel(row).press(b, '', [], { [c.cellValue]: key })
  }
  const busy = rowPanel ? Boolean(rowPanel(null).pressing) : false

  const schema = {
    0: {
      key: node.id,
      columns: columns.map((c, i) => ({
        accessor: c.field,
        // An icon before the label makes the header an element; its width is measured by the label.
        header: c.icon ? () => <span className="xeplr-factory-col-head"><Icon name={c.icon} />{c.label}</span> : c.label,
        headerText: c.label,
        enableSorting: c.sortable !== false,
        cell: ({ row }) => (
          <Cell column={c} row={row.original} index={row.index} first={i === 0} open={open} onCell={cellPressFor(c)} busy={busy}
                details={c.display === 'activity' && c.details ? () => rowDetails(node, c, row.original[recordKey]) : null}
                onOpenAt={open ? (where) => open(row.original, where) : null} />
        )
      })).concat(Array.isArray(p.rowMenu) && p.rowMenu.length ? [{
        // The "…" at the end of each row: the screen's rowMenu.
        // Nothing seen over the …: an empty header would fall back to the accessor's name.
        accessor: '__menu', header: () => <span aria-label="More" />, headerText: 'More', enableSorting: false,
        cell: ({ row }) => <RowMenu row={row.original} menu={p.rowMenu} onOpen={open} onRun={rowPanel ? (m) => setRunning({ row: row.original, button: rowMenuButton(m) }) : null} />
      }] : [])
    }
  }

  // A click anywhere on a row opens it; the first cell is also a real button,
  // for the keyboard. Clicks on the row's own buttons and links are theirs.
  function openFromRow(e) {
    if (!open || e.target.closest('button, a, input, select, .xeplr-factory-activity-box')) return
    const tr = e.target.closest('tbody tr')
    const marker = tr && tr.querySelector('[data-xf-row]')
    if (marker) open(rows[Number(marker.getAttribute('data-xf-row'))])
  }

  const kpis = Array.isArray(p.kpis) ? p.kpis : []
  const kpiCounts = list.kpis || {}
  const range = query.rangeFor ? query.rangeFor(node) : null
  const { options: pickOptions, value: pickValue } = pickOf(p, list, query)
  const picks = picksOf(p, list, query)
  // What the last row button said ("MV-0002: 2 received"), under the list.
  const rowPanelNow = rowPanel ? rowPanel(null) : null
  const rowNote = rowPanelNow ? rowPanelNow.note : null

  return (
    <div className="xeplr-factory-list xeplr-factory-list--fed" style={style}>
      {(range || kpis.length > 0) && (
        <div className="xeplr-factory-dash">
          {range && <RangePicker label={p.dateRange.label} presets={rangePresets(p.dateRange)} range={range} onChange={query.setDates} />}
          {kpis.length > 0 && (
            <div className="xeplr-factory-kpis" role="group" aria-label={p.title ? `${p.title} at a glance` : 'At a glance'}>
              {kpis.map((k) => {
                const on = query.kpi === k.key
                const n = kpiCounts[k.key]
                return (
                  <button
                    key={k.key}
                    type="button"
                    aria-pressed={on}
                    className={`xeplr-factory-kpi xeplr-factory-kpi--${k.tone || 'accent'}${on ? ' is-on' : ''}`}
                    onClick={() => query.setKpi(on ? '' : k.key)}
                  >
                    <span className="xeplr-factory-kpi-count">{n === undefined ? '—' : n}</span>
                    <span className="xeplr-factory-kpi-label">{k.label}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}
      <div className="xeplr-factory-list-tools">
        {p.title && <span className="xeplr-factory-list-title">{p.title}</span>}
        {/* The list's dropdown (pick): its options and the one in use are the function's. */}
        {pickOptions.length > 0 && (
          <label className="xeplr-factory-list-pick">
            {p.pick.label && <span className="xeplr-factory-range-label">{p.pick.label}</span>}
            <select className="xeplr-factory-range-preset" aria-label={p.pick.label || 'Choose'} value={pickValue}
                    onChange={(e) => query.setPick(e.target.value)}>
              {pickOptions.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
            </select>
          </label>
        )}
        {/* Several dropdowns (pick as [{ key, label }]): one each, the function's options. */}
        {picks.map((one) => (
          <label key={one.key} className="xeplr-factory-list-pick">
            {one.label && <span className="xeplr-factory-range-label">{one.label}</span>}
            <select className="xeplr-factory-range-preset" aria-label={one.label || 'Choose'} value={one.value}
                    onChange={(e) => query.setPickOf(one.key, e.target.value)}>
              {one.options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
            </select>
          </label>
        ))}
        {/* Download: the file a function writes for what the list shows now (props.download). */}
        {p.download && query.canDownload && <DownloadButton label={p.download.label} onDownload={() => query.download(node)} />}
        {/* New: the list's edit (or newScreen) form, called with the record
            these rows belong to (belongsTo) — this order's new task. */}
        {onNew && (p.actions || []).includes('new') && (p.newScreen || p.editScreen) && (
          <button type="button" className="xeplr-factory-list-new" onClick={onNew}>{newLabelOf(p)}</button>
        )}
        {p.search && p.search.placeholder && (
          <input
            type="search"
            className="xeplr-factory-list-search"
            aria-label={p.search.placeholder}
            placeholder={p.search.placeholder}
            value={typed}
            maxLength={200}
            onChange={(e) => { setTyped(e.target.value); query.setQ(e.target.value) }}
          />
        )}
        {chips.length > 0 && (
          <div className="xeplr-factory-chips" role="tablist" aria-label={p.title ? `Filter ${p.title}` : 'Filter'}>
            {chips.map((f) => (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={f.key === active}
                className={'xeplr-factory-chip' + (f.key === active ? ' is-on' : '')}
                onClick={() => query.setFilter(f.key === (chips[0] && chips[0].key) ? '' : f.key)}
              >
                {f.label}
                {counts[f.key] !== undefined && <span className="xeplr-factory-chip-count">{counts[f.key]}</span>}
              </button>
            ))}
          </div>
        )}
        {list.loading && <span className="xeplr-factory-hint">Loading…</span>}
        {list.error && <span className="xeplr-factory-error-inline" role="alert">{list.error}</span>}
      </div>
      {rows.length === 0
        ? !list.loading && !list.error && <div className="xeplr-factory-list-empty">{query.q || query.kpi || (range && range.from) ? 'Nothing matches.' : p.empty || 'Nothing here yet.'}</div>
        : p.layout === 'cards'
          ? <Cards rows={rows} columns={columns} pageSize={pageSize} open={open} highlight={p.highlight} dim={p.dim} isOpen={(row) => openId !== null && String(row[recordKey]) === openId} cellPressFor={cellPressFor} busy={busy} />
          : (
          <div className={'xeplr-factory-fed-table' + (open ? ' is-openable' : '')} onClick={openFromRow}>
            <XeplrTable
              data={rows}
              schema={schema}
              showToolbar={false}
              enableFiltering={false}
              pageSize={pageSize}
              enablePagination={rows.length > pageSize}
              rowActions={rowActions.length ? rowActions : undefined}
              rowClassName={(row) => [p.highlight && row && row[p.highlight] ? 'xeplr-factory-row-marked' : '', p.dim && row && row[p.dim] ? 'xeplr-factory-row-dim' : '',
                openId !== null && row && String(row[recordKey]) === openId ? 'xeplr-factory-row-open' : ''].filter(Boolean).join(' ') || null}
            />
          </div>
        )}
      {running && rowPanel && <RunButton button={running.button} panel={rowPanel(running.row)} onClose={() => setRunning(null)} />}
      {rowNote && !running && (
        <span className={`xeplr-factory-list-note xeplr-factory-list-note--${rowNote.kind}`} role={rowNote.kind === 'error' ? 'alert' : 'status'}>
          {rowNote.text}
          <button type="button" className="xeplr-factory-list-note-close" aria-label="Dismiss" onClick={rowPanelNow.clearNote}>×</button>
        </span>
      )}
    </div>
  )
}

/** From–To: a preset, or two days typed. Whatever is chosen is kept as one value. */
function RangePicker({ label, presets, range, onChange }) {
  const custom = !range.preset
  const [from, setFrom] = useState(range.from)
  const [to, setTo] = useState(range.to)
  useEffect(() => { setFrom(range.from); setTo(range.to) }, [range.from, range.to])
  const typed = (f, t) => {
    setFrom(f); setTo(t)
    if ((f === '' || isDay(f)) && (t === '' || isDay(t)) && !(f && t && f > t)) onChange(customRange(f, t))
  }
  return (
    <div className="xeplr-factory-range" role="group" aria-label={label ? `${label} between` : 'Dates'}>
      {label && <span className="xeplr-factory-range-label">{label}</span>}
      <select
        className="xeplr-factory-range-preset"
        aria-label={label ? `${label}: range` : 'Range'}
        value={custom ? 'custom' : range.preset}
        onChange={(e) => onChange(e.target.value === 'custom' ? customRange(range.from, range.to) : e.target.value)}
      >
        {presets.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        <option value="custom">Between…</option>
      </select>
      {(custom || range.from || range.to) && (
        <span className="xeplr-factory-range-days">
          <input type="date" className="xeplr-factory-range-day" aria-label="From" value={from} max={to || undefined}
                 onChange={(e) => typed(e.target.value, to)} />
          <span aria-hidden="true">–</span>
          <input type="date" className="xeplr-factory-range-day" aria-label="To" value={to} min={from || undefined}
                 onChange={(e) => typed(from, e.target.value)} />
        </span>
      )}
    </div>
  )
}

/** Whether a column's second line (`sub`) has anything to say for this row. */
function hasSub(c, row) {
  return Boolean(c.sub) && row[c.sub] !== undefined && row[c.sub] !== null && row[c.sub] !== ''
}

/** One cell: the server's text, and how this column draws it. */
function Cell({ column: c, row, index, first, open, details, onOpenAt, onCell, busy }) {
  const value = row[c.field]
  const shown = c.text ? row[c.text] : value
  const badges = (c.badges || []).filter((b) => row[b.field])
  const marker = first ? { 'data-xf-row': index } : {}
  const cellTone = c.toneFrom && BADGE_TONES.includes(row[c.toneFrom]) ? row[c.toneFrom] : null
  const tone = cellTone && c.display !== 'chip' ? ' xeplr-factory-cell--' + cellTone : ''
  const bold = c.bold ? ' is-bold' : ''

  if (c.display === 'steps') return <Steps value={value} marker={marker} />
  if (c.display === 'cells') return <CellStrip value={value} marker={marker} onPress={onCell ? (key) => onCell(row, key) : null} busy={busy} />

  if (c.display === 'progress') {
    const bar = <Progress value={value} words={c.text ? text(row[c.text]) : null} tone={cellTone || c.tone} />
    if (first && open) return <button type="button" className="xeplr-factory-cell xeplr-factory-cell-open" onClick={(e) => { e.stopPropagation(); open(row) }} {...marker}>{bar}</button>
    return <span className="xeplr-factory-cell" {...marker}>{bar}</span>
  }

  if (c.display === 'chip') {
    const zero = isNothing(value) && isNothing(shown)
    const t = zero ? 'zero' : (cellTone || c.tone || 'accent')
    const icon = c.iconFrom && COLUMN_ICONS.includes(row[c.iconFrom]) ? <Icon name={row[c.iconFrom]} size={14} /> : null
    const chip = <span className={'xeplr-factory-pill xeplr-factory-pill--' + t + bold}>{icon}{text(shown)}</span>
    // The second line under it, as any cell has — how long a step has waited.
    const pill = hasSub(c, row) ? <>{chip}<span className="xeplr-factory-cell-sub">{text(row[c.sub])}</span></> : chip
    if (first && open) return <button type="button" className="xeplr-factory-cell xeplr-factory-cell-open" onClick={(e) => { e.stopPropagation(); open(row) }} {...marker}>{pill}</button>
    return <span className="xeplr-factory-cell" {...marker}>{pill}</span>
  }

  if (c.display === 'images') {
    const pics = Array.isArray(value) ? value.filter((x) => x && x.src) : []
    const more = c.more ? Number(row[c.more]) || 0 : 0
    return (
      <span className="xeplr-factory-thumbs" {...marker}>
        {pics.map((img, n) => <img key={n} src={img.src} alt={img.name || ''} title={img.name || ''} loading="lazy" />)}
        {more > 0 && <small>+{more}</small>}
      </span>
    )
  }

  if (c.display === 'items') {
    const items = itemsOf(value)
    return (
      <span className="xeplr-factory-items-line" {...marker}>
        {items.map((it, n) => (
          <span key={n} className="xeplr-factory-items-chip">
            {it.src && <img src={it.src} alt="" loading="lazy" />}
            <span>{[it.qty > 1 ? it.qty + ' ×' : '', it.name, it.detail].filter(Boolean).join(' ')}</span>
          </span>
        ))}
      </span>
    )
  }

  if (c.display === 'activity') {
    return <Activity text={text(shown)} details={details} detailsAs={c.detailsAs} onOpenAt={onOpenAt} marker={marker} />
  }

  const body = (
    <>
      <span className="xeplr-factory-cell-main">{text(shown)}</span>
      {badges.map((b) => <span key={b.field} className={`xeplr-factory-badge xeplr-factory-badge--${b.tone || 'accent'}`}>{b.label}</span>)}
      {hasSub(c, row) && <span className="xeplr-factory-cell-sub">{text(row[c.sub])}</span>}
    </>
  )
  // The first cell of a row that opens is a button: the keyboard's way in.
  if (first && open) {
    return <button type="button" className={'xeplr-factory-cell xeplr-factory-cell-open' + tone + bold} onClick={(e) => { e.stopPropagation(); open(row) }} {...marker}>{body}</button>
  }
  return <span className={'xeplr-factory-cell' + tone + bold} {...marker}>{body}</span>
}

/**
 * HOW FAR ALONG (display "progress"): "3 of 5 tasks" over a thin bar — the
 * column's tone, success once all are done. `words`: the row's own text for
 * it (the column's `text`), else the count as said by progressOf.
 */
function Progress({ value, words, tone }) {
  const pr = progressOf(value)
  if (!pr) return <span className="xeplr-factory-progress">{words || '—'}</span>
  const t = pr.complete ? 'success' : (BADGE_TONES.includes(tone) ? tone : 'accent')
  const said = words || pr.words
  return (
    <span className={'xeplr-factory-progress xeplr-factory-progress--' + t}>
      <span className="xeplr-factory-progress-words">{said}</span>
      <span className="xeplr-factory-progress-bar" role="progressbar" aria-label={said} aria-valuemin={0} aria-valuemax={pr.of} aria-valuenow={Math.min(pr.done, pr.of)}>
        <span className="xeplr-factory-progress-fill" style={{ width: `${Math.round(pr.ratio * 100)}%` }} />
      </span>
    </span>
  )
}

/** 0, empty or nothing: a chip with no tone. */
function isNothing(v) {
  return v === null || v === undefined || v === '' || v === 0 || v === '0'
}

/** An "items" value: [{ src, name, detail, qty }], anything else dropped. */
function itemsOf(value) {
  return (Array.isArray(value) ? value : []).filter((x) => x && typeof x === 'object' && (x.src || x.name))
    .map((x) => ({ src: x.src || '', name: text(x.name), detail: text(x.detail), qty: Number(x.qty) || 0 }))
}

/**
 * A CARD PER ROW. The first column is the heading (a button when rows open —
 * the keyboard's way in; a tap anywhere else on the card opens it too), with
 * its badges; an "items" column draws each thing large, with its name, its
 * detail and how many; the other columns are lines under their labels. The
 * first `pageSize` cards, then "Show more".
 */
function Cards({ rows, columns, pageSize, open, highlight, dim, isOpen, cellPressFor, busy }) {
  const [shown, setShown] = useState(pageSize)
  const [head, ...rest] = columns
  const onCard = (e, row) => {
    if (!open || e.target.closest('button, a, input, select')) return
    open(row)
  }
  return (
    <div className="xeplr-factory-cards">
      {rows.slice(0, shown).map((row, i) => {
        const title = head ? text(head.text ? row[head.text] : row[head.field]) : ''
        const badges = head ? (head.badges || []).filter((b) => row[b.field]) : []
        return (
          <article
            key={row.id || i}
            className={'xeplr-factory-card' + (open ? ' is-openable' : '') + (highlight && row[highlight] ? ' is-marked' : '') + (dim && row[dim] ? ' is-dim' : '') + (isOpen && isOpen(row) ? ' is-open' : '')}
            onClick={(e) => onCard(e, row)}
          >
            <header className="xeplr-factory-card-head">
              {open
                ? <button type="button" className="xeplr-factory-card-title" onClick={() => open(row)}>{title}</button>
                : <span className="xeplr-factory-card-title">{title}</span>}
              {badges.map((b) => <span key={b.field} className={`xeplr-factory-badge xeplr-factory-badge--${b.tone || 'accent'}`}>{b.label}</span>)}
              {head && head.sub && row[head.sub] ? <span className="xeplr-factory-card-sub">{text(row[head.sub])}</span> : null}
            </header>
            {rest.map((c) => <CardPart key={c.field} column={c} row={row} onCell={cellPressFor ? cellPressFor(c) : null} busy={busy} />)}
          </article>
        )
      })}
      {rows.length > shown && (
        <button type="button" className="xeplr-factory-cards-more" onClick={() => setShown((n) => n + pageSize)}>
          Show more ({rows.length - shown})
        </button>
      )}
    </div>
  )
}

function CardPart({ column: c, row, onCell, busy }) {
  const value = row[c.field]
  if (c.display === 'cells') return <CellStrip value={value} onPress={onCell ? (key) => onCell(row, key) : null} busy={busy} />
  if (c.display === 'items') {
    const items = itemsOf(value)
    if (!items.length) return null
    return (
      <ul className="xeplr-factory-card-items" aria-label={c.label || 'Items'}>
        {items.map((it, n) => (
          <li key={n} className="xeplr-factory-card-item">
            {it.src
              ? <img src={it.src} alt={it.name} loading="lazy" />
              : <span className="xeplr-factory-card-noimg" aria-hidden="true">No picture</span>}
            <span className="xeplr-factory-card-item-text">
              {it.qty > 0 && <span className="xeplr-factory-card-qty">{it.qty} ×</span>}
              <span className="xeplr-factory-card-item-name">{it.name}</span>
              {it.detail && <span className="xeplr-factory-card-item-detail">{it.detail}</span>}
            </span>
          </li>
        ))}
      </ul>
    )
  }
  if (c.display === 'progress') {
    if (!progressOf(value) && !(c.text && row[c.text])) return null
    return (
      <div className="xeplr-factory-card-line">
        {c.label && <span className="xeplr-factory-card-label">{c.label}</span>}
        <Progress value={value} words={c.text ? text(row[c.text]) : null} tone={c.tone} />
      </div>
    )
  }
  if (c.display === 'images') {
    const pics = Array.isArray(value) ? value.filter((x) => x && x.src) : []
    if (!pics.length) return null
    return <span className="xeplr-factory-thumbs">{pics.map((img, n) => <img key={n} src={img.src} alt={img.name || ''} loading="lazy" />)}</span>
  }
  const shown = text(c.text ? row[c.text] : value)
  const sub = c.sub ? text(row[c.sub]) : ''
  if (!shown && !sub) return null
  return (
    <p className="xeplr-factory-card-line">
      {c.label && <span className="xeplr-factory-card-label">{c.label}</span>}
      <span>{[shown, sub].filter(Boolean).join(' · ')}</span>
    </p>
  )
}

function text(v) {
  if (v === undefined || v === null) return ''
  return typeof v === 'object' ? JSON.stringify(v) : String(v)
}

/**
 * WHAT LAST HAPPENED, and a box with the latest few — on hover or focus,
 * loaded the first time and kept until the line changes. Drawn at the page's
 * root so the table's scrolling never clips it; under its cell, or above it
 * near the bottom of the window. A tap on a phone opens the row instead.
 */
function Activity({ text: line, details, detailsAs, onOpenAt, marker }) {
  const asSteps = detailsAs === 'steps'
  const width = asSteps ? STEPS_BOX_WIDTH : BOX_WIDTH
  const cellRef = useRef(null)
  const timer = useRef(null)
  const [box, setBox] = useState(null)              // { top, left, maxHeight, above }
  const [items, setItems] = useState(null)          // { line, list, error }

  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => { setItems(null) }, [line])

  if (!details) return <span className="xeplr-factory-cell xeplr-factory-activity" {...marker}>{line}</span>

  function show() {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const r = cellRef.current && cellRef.current.getBoundingClientRect()
      if (!r) return
      const below = window.innerHeight - r.bottom - 16
      const above = below < MIN_BELOW
      const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8))
      setBox(above
        ? { left, bottom: window.innerHeight - r.top + 8, maxHeight: Math.min(BOX_MAX_HEIGHT, r.top - 16), above }
        : { left, top: r.bottom + 8, maxHeight: Math.min(BOX_MAX_HEIGHT, below), above })
      if (!items || items.line !== line) {
        details().then(
          (list) => setItems({ line, list: Array.isArray(list) ? list : [], error: null }),
          (err) => setItems({ line, list: [], error: err.message || 'Could not load' })
        )
      }
    }, OPEN_DELAY_MS)
  }
  function hide() {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setBox(null), CLOSE_DELAY_MS)
  }
  // Touch has no hover: a tap is the row's, which opens it.
  const hoverable = typeof window === 'undefined' || !window.matchMedia || !window.matchMedia('(hover: none)').matches

  return (
    <span
      ref={cellRef}
      className="xeplr-factory-cell xeplr-factory-activity"
      tabIndex={hoverable ? 0 : undefined}
      onMouseEnter={hoverable ? show : undefined}
      onMouseLeave={hoverable ? hide : undefined}
      onFocus={hoverable ? show : undefined}
      onBlur={hoverable ? hide : undefined}
      {...marker}
    >
      {line}
      {box && typeof document !== 'undefined' && createPortal(
        <div
          className={'xeplr-factory-activity-box' + (asSteps ? ' xeplr-factory-activity-box--steps' : '')}
          role="dialog"
          aria-label={asSteps ? 'Steps' : 'Latest activity'}
          style={{ left: box.left, top: box.top, bottom: box.bottom, maxHeight: box.maxHeight, width: asSteps ? undefined : BOX_WIDTH }}
          onMouseEnter={() => clearTimeout(timer.current)}
          onMouseLeave={hide}
        >
          {!items && <div className="xeplr-factory-hint">Loading…</div>}
          {items && items.error && <div className="xeplr-factory-error-inline" role="alert">{items.error}</div>}
          {items && !items.error && !items.list.length && <div className="xeplr-factory-hint">Nothing yet.</div>}
          {asSteps && items && !items.error && items.list.length > 0 && (stepRowsOf(items.list)
            // SEVERAL ROWS (an order's trips): each a label and its own steps.
            ? stepRowsOf(items.list).map((g, i) => (
              <div key={i} className="xeplr-factory-activity-steps-row">
                <span className="xeplr-factory-activity-steps-label">{g.label}{g.sub ? <span className="xeplr-factory-activity-sub"> · {g.sub}</span> : null}</span>
                <Steps value={g.steps} notYet="Not yet" />
              </div>
            ))
            : <Steps value={items.list} notYet="Not yet" />)}
          {!asSteps && items && items.list.map((it, i) => {
            const body = (
              <>
                <span className="xeplr-factory-activity-text">{text(it.text)}</span>
                {(it.sub || it.at) && <span className="xeplr-factory-activity-sub">{[it.sub, it.at].filter(Boolean).map(text).join(' · ')}</span>}
              </>
            )
            return it.open && onOpenAt
              ? <button key={i} type="button" className="xeplr-factory-activity-item" onClick={(e) => { e.stopPropagation(); setBox(null); onOpenAt(it.open) }}>{body}</button>
              : <div key={i} className="xeplr-factory-activity-item">{body}</div>
          })}
        </div>,
        portalHost()
      )}
    </span>
  )
}

/**
 * A "cells" column: a strip of small boxes — a month's days for one person —
 * each its label (the day) over its text (the mark), in its tone. A press
 * runs the column's button for that cell; a disabled one (a Sunday, a day on
 * leave) does nothing.
 */
function CellStrip({ value, marker = {}, onPress, busy }) {
  const cells = cellsOf(value)
  return (
    <span className="xeplr-factory-cellstrip" {...marker}>
      {cells.map((x) => (
        <button
          key={x.key}
          type="button"
          className={'xeplr-factory-cellbox' + (x.tone ? ' xeplr-factory-cellbox--' + x.tone : '') + (x.text ? ' has-mark' : '')}
          title={x.title || x.key}
          aria-label={[x.title || x.key, x.text].filter(Boolean).join(': ')}
          disabled={x.disabled || !onPress || busy}
          onClick={(e) => { e.stopPropagation(); if (onPress) onPress(x.key) }}
        >
          <small>{x.label}</small>
          <b>{x.text || '\u00a0'}</b>
        </button>
      ))}
    </span>
  )
}

/** A list's Download: "Preparing…" while the file is written, what went wrong if it did. */
function DownloadButton({ label, onDownload }) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)
  return (
    <>
      <button type="button" className="xeplr-factory-list-new xeplr-factory-list-download" disabled={busy}
              onClick={async () => { setBusy(true); setProblem(null); try { await onDownload() } catch (e) { setProblem(e.message || 'Could not download') } finally { setBusy(false) } }}>
        {busy ? 'Preparing…' : '⬇ ' + (label || 'Download')}
      </button>
      {problem && <span className="xeplr-factory-error-inline" role="alert">{problem}</span>}
    </>
  )
}
