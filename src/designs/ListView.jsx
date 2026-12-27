import { XeplrTable } from '@xeplr/ui-table'
import { displayValue, listCellText, listColumns, listSource } from '../values.js'
import { newLabelOf } from '../fold.js'
import { boxStyle, fieldStyle } from './styles.js'
import FedList from './FedList.jsx'
import BulkAdd from './BulkAdd.jsx'
import { useState } from 'react'

// A list of the saved records, in @xeplr/ui-table.
//
// On the canvas (design) it is a still picture of the columns — there are no
// records while designing. Live, rows come from the host's fetchRecords.
// Edit and New open the list's edit screen in a popup (`editScreen`), or, for a
// list on a form, load the row into the form's own fields. Delete removes it.

export default function ListView({ readOnly, node, doc, design, list, onEdit, onDelete, onNew, currentId, recordKey = 'id', canDelete, fieldNodes, optionsFor, extraActions = [], query, rowDetails, onOpen, bulk, rowPanel, openId = null }) {
  const p = node.props || {}
  // Add several (bulkAdd): a grid of the edit screen's fields, saved in one go.
  const [bulkOpen, setBulkOpen] = useState(false)
  // Rows a function works out: their own view — search, chips, the server's text.
  if (!design && p.rowsFrom && list) {
    return <FedList node={node} list={list} query={query || { q: '', filter: '', setQ: () => {}, setFilter: () => {} }} onOpen={onOpen || onEdit} onNew={onNew} rowDetails={rowDetails} recordKey={recordKey} extraActions={extraActions} rowPanel={rowPanel} openId={openId} />
  }
  // The rows are passed in because a list of ANOTHER table has no other
  // description of itself — see listColumns.
  const columns = listColumns(doc, node, undefined, (list && list.rows) || [])
  const actions = p.actions || ['new', 'edit', 'delete']
  const style = { ...fieldStyle(p.style), ...boxStyle(p.style) }

  if (design) {
    return (
      <div className="xeplr-factory-list xeplr-factory-list--design" style={style}>
        <div className="xeplr-factory-list-head">
          <span className="xeplr-factory-list-title">{p.title}</span>
          <span className="xeplr-factory-hint">from {listSource(doc, node) || 'no table'}</span>
          {actions.includes('new') && <span className="xeplr-factory-list-new">{newLabelOf(p)}</span>}
        </div>
        <table className="xeplr-factory-list-mock">
          <thead>
            <tr>
              {columns.map((c) => <th key={c.field}>{c.label}</th>)}
              {(actions.includes('edit') || actions.includes('delete')) && <th />}
            </tr>
          </thead>
          <tbody>
            {[0, 1, 2].map((i) => (
              <tr key={i}>{columns.map((c) => <td key={c.field}><span className="xeplr-factory-list-bar" /></td>)}{(actions.includes('edit') || actions.includes('delete')) && <td />}</tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  const byField = Object.fromEntries((fieldNodes || []).map((n) => [n.props.name, n]))
  // What the table shows: a dropdown's NAME and Yes/No — the raw record is kept
  // alongside, so Edit opens exactly what was saved.
  const rows = (list.rows || []).map((rec) => {
    const shown = { __record: rec }
    columns.forEach((c) => {
      const f = byField[c.field]
      shown[c.field] = displayValue(f, rec[c.field], f && f.type === 'dropdown' ? optionsFor(f).items : undefined)
    })
    return shown
  })

  const rowActions = []
  if (actions.includes('edit')) {
    // Read-only: the row opens to be read, so the button says so.
    rowActions.push({ key: 'edit', label: readOnly ? 'View' : 'Edit', onClick: (row) => onEdit(row.__record) })
  }
  if (actions.includes('delete') && canDelete) {
    rowActions.push({
      key: 'delete',
      label: 'Delete',
      variant: 'danger',
      onClick: (row) => {
        // eslint-disable-next-line no-alert
        if (typeof window === 'undefined' || window.confirm('Delete this record?')) onDelete(row.__record)
      }
    })
  }

  // The app's own buttons (hooks.actions), after the built-in ones.
  extraActions.forEach((a, i) => {
    rowActions.push({ key: 'extra-' + i + '-' + a.label, label: a.label, variant: a.variant, onClick: (row) => a.onClick(row.__record) })
  })

  // A column that names a row action ("edit", or the id of one the page's
  // hooks add) shows its value as a link running it — the order number opens
  // the order. An action the page does not add: the value as plain text.
  const byAction = { edit: actions.includes('edit') ? (rec) => onEdit(rec) : null }
  extraActions.forEach((a) => { if (a.id) byAction[a.id] = (rec) => a.onClick(rec) })
  const tableColumns = columns.map((c) => {
    const run = c.action ? byAction[c.action] : null
    // A date reads as words in its cell; the row keeps the stored value, which
    // is what the column sorts and filters by (listCellText).
    if (!run) return { accessor: c.field, header: c.label, cell: (ctx) => listCellText(ctx.getValue()) ?? '' }
    return {
      accessor: c.field, header: c.label,
      cell: (ctx) => {
        const value = ctx.getValue()
        if (value === null || value === undefined || value === '') return ''
        return (
          <button type="button" className="xeplr-factory-cell-link"
            onClick={(e) => { e.stopPropagation(); run(ctx.row.original.__record) }}>
            {String(listCellText(value))}
          </button>
        )
      }
    }
  })

  const pageSize = p.pageSize || 10
  const title = <span className="xeplr-factory-list-title">{p.title}</span>
  const notes = (
    <>
      {list.loading && <span className="xeplr-factory-hint">Loading…</span>}
      {list.error && <span className="xeplr-factory-error-inline" role="alert">{list.error}</span>}
    </>
  )
  const canBulk = Boolean(p.bulkAdd && p.editScreen && actions.includes('new') && bulk && onNew)
  // No onNew: the screen is read-only (or the host offers no adding) — no + New.
  const newButton = actions.includes('new') && Boolean(onNew) && (
    <>
      {canBulk && <button type="button" className="xeplr-factory-list-more" onClick={() => setBulkOpen(true)}>Add several</button>}
      <button type="button" className="xeplr-factory-list-new" onClick={onNew}>{newLabelOf(p)}</button>
    </>
  )
  const bulkDialog = canBulk && bulkOpen && <BulkAdd bulk={bulk} title={p.title} onClose={() => setBulkOpen(false)} />

  // ONE CARD. With rows, the title and + New ride in the table's own toolbar
  // rather than in a header bar stacked on top of it — two bars, two frames,
  // and a "Clear Sort" nobody asked for. Paging shows only when there is more
  // than one page of it.
  // Nothing to show yet: the header alone, over the empty state. (Loading and
  // errors over rows already shown stay in the toolbar — the table does not
  // blink away on every refresh.)
  if (rows.length === 0) {
    return (
      <div className="xeplr-factory-list" style={style}>
        <div className="xeplr-factory-list-head">{title}{notes}{newButton}</div>
        {!list.loading && !list.error && <div className="xeplr-factory-list-empty">Nothing saved yet.</div>}
        {bulkDialog}
      </div>
    )
  }

  return (
    <div className="xeplr-factory-list xeplr-factory-list--table" style={style}>
      <XeplrTable
        data={rows}
        schema={{ 0: { key: listSource(doc, node) || 'records', columns: tableColumns } }}
        pageSize={pageSize}
        enablePagination={rows.length > pageSize}
        rowActions={rowActions.length ? rowActions : undefined}
        // The row open: in the form's fields (currentId), or beside the list (openId, openIn 'side').
        rowClassName={(row) => (row.__record && ((currentId !== null && currentId !== undefined && row.__record[recordKey] === currentId) || (openId !== null && String(row.__record[recordKey]) === openId)) ? 'xeplr-factory-row-open' : null)}
        enableFiltering={rows.length > 5}
        toolbarLeading={() => <>{title}{notes}</>}
        toolbarActions={() => newButton || null}
      />
      {bulkDialog}
    </div>
  )
}
