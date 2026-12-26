import { useState } from 'react'
import { optionsSourceOf } from '../dependent.js'
import ControlView from './ControlView.jsx'
import { contentBottom, inputNodes, readingOrder, MARGIN } from '../document.js'
import { screenStyle } from './styles.js'
import { CHOICE_TYPES, isTabs } from '../controls.js'
import { readEmpty } from '../values.js'
import ButtonsView from './ButtonsView.jsx'

// A saved screen, drawn. Presentation only — everything comes from
// useFactoryScreen.
//
// NO MEASURING. Positions are CSS: x and w as percentages of the width, y and h
// in container-query units (cqw = 1% of the screen's width) times the aspect.
// The screen is never wider than the width it was designed at, so what was
// designed at 800px is shown at 800px, and only a narrower screen scales it.
//
// ON A PHONE IT STACKS. Positions are handed to CSS as variables (--xf-x, …),
// not as left/top, so factory.css can drop them below 640px and lay the fields
// out one per row in reading order (--xf-order) — full width, at real sizes.
// Scaled down instead, an 800px design on a 360px phone is text in boxes too
// small to tap. The desktop layout does not change.
//
// SAVE IS A BUTTON, AND AN AJAX CALL — never a form submit. The <form> below
// exists for semantics only: its submit is swallowed, so Enter in a field
// posts nothing and saves nothing. Only the Save button saves.
//
// ONE FOOTER. Back, "Step 2 of 3" with the save status under it, then Next,
// Cancel and Save — a single bar under the fields, inset by the screen's
// margin so its edges line up with theirs. A panel of buttons placed there
// (`place: 'footer'`) sits in it too, at its start — the record's own
// buttons beside Save, not somewhere up among the fields.
//
// READ-ONLY (ctrl.readOnly — FactoryScreen `readOnly`): for someone who may
// only look. Fields read as words, and nothing that changes the record is
// drawn: no Save, no panels of buttons, no + New, delete or row functions on
// its lists. A field with nothing in it is left out (readEmpty). A feed stays — its comments and card buttons are the server's to
// offer, per person — and so do Back/Next between steps.

const STATUS = {
  idle: '',
  pending: 'Unsaved changes',
  saving: 'Saving…',
  saved: 'Saved',
  incomplete: 'Fill in the required fields',
  invalid: 'Fix the highlighted fields to save'
}

/** What the background save is doing, in words. */
function SaveStatus({ ctrl }) {
  // A screen with no table of its own (a review in a workflow) saves nothing,
  // so "Unsaved changes" and "Saved" would describe something that is not
  // happening. What still matters there is a field left wrong.
  const keeps = Boolean(ctrl.document && ctrl.document.source)
  const quiet = !keeps && (ctrl.status === 'pending' || ctrl.status === 'saved' || ctrl.status === 'saving')
  const text = quiet ? '' : ctrl.status === 'error' ? `Not saved — ${ctrl.saveError}` : STATUS[ctrl.status]
  return (
    <span className={`xeplr-factory-footer-status xeplr-factory-footer-status--${ctrl.status}`} role="status" aria-live="polite">
      {text}
    </span>
  )
}

/**
 * Back and Next, under the page. Next holds at a step whose own fields are not
 * filled in — and shows why, rather than moving on and leaving a problem
 * behind on a step nobody is looking at.
 */
function StepNav({ ctrl, node, status, children }) {
  const at = ctrl.steps.active(node.id)
  const total = ctrl.steps.count(node.id)
  const off = ctrl.steps.disabled(node.id)
  const unfinished = ctrl.steps.fieldsOn(node.id, at).filter((n) => ctrl.allErrors[n.props.name])
  // Back and Next go to the nearest step that is switched on, passing over any
  // the app has ruled out; null means there is none that way.
  const back = ctrl.steps.nextOpen(node.id, 'back')
  const forward = ctrl.steps.nextOpen(node.id, 'next')
  const go = (to, direction) => {
    if (to === null) return
    if (direction === 'next' && unfinished.length) { unfinished.forEach((n) => ctrl.touch(n)); return }
    ctrl.steps.go(node.id, to, direction)
  }
  // "Step 2 of 4" counts the steps that apply, not the ones ruled out.
  const live = total - off.length
  const place = at - off.filter((i) => i < at).length + 1
  // A screen that moves on to something else when it is finished — the next
  // screen of a flow — has ONE way forward: this form's own steps first, then
  // that. Two buttons both called Next, one of which skips the steps still to
  // do, is how a journey gets left half filled in.
  const handsOn = Boolean(children) && Boolean(ctrl.doneLabel)
  const lastStep = forward === null
  return (
    // Moving between steps (Back, Next) sits on the left as quiet buttons;
    // Save — the one thing that writes — is the only filled button, on the
    // right. In a flow, Next IS the way forward, so there it stays filled.
    <div className="xeplr-factory-footer xeplr-factory-stepnav">
      <button type="button" className="xeplr-factory-secondary" onClick={() => go(back, 'back')} disabled={back === null}>Back</button>
      {!handsOn && (
        <button type="button" className="xeplr-factory-secondary" onClick={() => go(forward, 'next')} disabled={lastStep}>Next</button>
      )}
      <div className="xeplr-factory-footer-mid">
        <span className="xeplr-factory-stepnav-where">Step {place} of {live}</span>
        {status}
      </div>
      {handsOn && !lastStep && (
        <button type="button" className="xeplr-factory-primary" onClick={() => go(forward, 'next')}>Next</button>
      )}
      {(!handsOn || lastStep) && children}
    </div>
  )
}

/**
 * A WORKFLOW STEP'S OWN BUTTONS (Approve / Send back): each saves what is
 * unsaved, then moves the run on, saying which was pressed — its arrows
 * branch on it. The first is the main one. One that asks for a note (Send
 * back: "say why") opens a note box first; a required note keeps its button
 * off until something is typed.
 */
function StepButtons({ ctrl, saving }) {
  const [asking, setAsking] = useState(null)
  const [typed, setTyped] = useState('')
  const busy = saving || ctrl.sending
  const go = (b, note) => ctrl.flush().then((r) => { if (r && r.ok) ctrl.done(r, b.key, note || undefined) })
  if (asking) {
    const required = asking.note === 'required'
    const note = typed.trim()
    return (
      <div className="xeplr-factory-step-note" role="group" aria-label={asking.label}>
        <label className="xeplr-factory-step-note-field">
          <span className="xeplr-factory-step-note-label">{required ? 'Say why (needed for ' + asking.label + ')' : 'Note (optional)'}</span>
          <textarea className="xeplr-factory-step-note-input" rows={3} maxLength={NOTE_MAX} value={typed} autoFocus
            onChange={(e) => setTyped(e.target.value)} />
        </label>
        <div className="xeplr-factory-step-note-buttons">
          <button type="button" className="xeplr-factory-secondary" disabled={busy} onClick={() => { setAsking(null); setTyped('') }}>Cancel</button>
          <button type="button" className={asking.tone === 'danger' ? 'xeplr-factory-danger' : 'xeplr-factory-primary'} disabled={busy || (required && !note)} onClick={() => go(asking, note)}>{asking.label}</button>
        </div>
      </div>
    )
  }
  return (
    <>
      {ctrl.doneButtons.slice().reverse().map((b, i, list) => (
        <button key={b.key} type="button" disabled={busy}
          className={STEP_TONE_CLASS[b.tone] || (i === list.length - 1 ? 'xeplr-factory-primary' : 'xeplr-factory-secondary')}
          onClick={() => (b.note ? setAsking(b) : go(b))}>
          {b.label}
        </button>
      ))}
    </>
  )
}

/** A step button's tone (flow.js FLOW_BUTTON_TONES) → its look; none is by place, the first the main one. */
const STEP_TONE_CLASS = { primary: 'xeplr-factory-primary', neutral: 'xeplr-factory-secondary', danger: 'xeplr-factory-danger' }

/** The longest note a step's button takes — the engine's own limit. */
const NOTE_MAX = 2000

/**
 * The ways out, at the end of the footer.
 *
 *   Save    one AJAX call. On a page or in a popup (the host gave onDone) it
 *           then goes back; a form embedded in a page stays, showing "Saved".
 *   Cancel  goes back without saving — asking first if anything is unsaved.
 *           Only where there is somewhere to go back to.
 *
 * Inside a flow the flow names the button (doneLabel, "Next"): it saves what
 * is unsaved, then moves the journey on — one button, not two.
 */
function SaveButtons({ ctrl }) {
  const saving = ctrl.status === 'saving'
  // A WORKFLOW STEP'S OWN BUTTONS (Approve / Send back): each saves what is
  // unsaved, then moves the run on, saying which was pressed — its arrows
  // branch on it. The first is the main one.
  if (ctrl.doneButtons && ctrl.doneButtons.length) return <StepButtons ctrl={ctrl} saving={saving} />
  if (ctrl.doneLabel) {
    return (
      <button type="button" className="xeplr-factory-primary" disabled={saving}
        onClick={() => ctrl.flush().then((r) => { if (r && r.ok) ctrl.done(r) })}>
        {ctrl.doneLabel}
      </button>
    )
  }
  const save = () => ctrl.save().then((r) => { if (r && r.ok && ctrl.done) ctrl.done() })
  return (
    <>
      {ctrl.done && (
        <button type="button" className="xeplr-factory-secondary" disabled={saving}
          onClick={() => { if (ctrl.confirmDiscard()) ctrl.done() }}>
          Cancel
        </button>
      )}
      <button type="button" className="xeplr-factory-primary" disabled={saving} onClick={save}>
        {saving ? 'Saving…' : 'Save'}
      </button>
    </>
  )
}

export default function ScreenSample({ ctrl, className, style, renderPopup, renderSubform, renderCreator, canLeavePopup }) {
  const { document: doc } = ctrl

  if (ctrl.documentErrors.length) {
    return (
      <div className="xeplr-factory-invalid" role="alert">
        <strong>This screen cannot be shown — its definition has problems:</strong>
        <ul>
          {ctrl.documentErrors.map((e, i) => <li key={i}><code>{e.path || '(screen)'}</code> {e.message}</li>)}
        </ul>
      </div>
    )
  }

  const aspect = doc.aspect
  // Only what the open steps show — the page is as tall as the step being
  // filled in, not as tall as every step stacked up.
  const visible = ctrl.visibleNodes && ctrl.visibleNodes.length ? ctrl.visibleNodes : doc.nodes
  // Buttons that sit in the footer are drawn there, not on the page.
  // Only where this screen draws its own plain footer: with Back / Next, or
  // inside another form, they stay where they were placed.
  const plainFooter = !ctrl.embedded && !ctrl.steps.nodes.some((n) => !isTabs(n))
  const inFooter = (n) => plainFooter && n.type === 'buttons' && n.props && n.props.place === 'footer'
  const readOnly = Boolean(ctrl.readOnly)
  const footerPanels = readOnly ? [] : visible.filter(inFooter)
  // Read-only: no panels of buttons, and no field with nothing in it.
  const shown = visible.filter((n) => !inFooter(n) && !(readOnly && (n.type === 'buttons' || readEmpty(n, n.props && n.props.name ? ctrl.values[n.props.name] : undefined))))
  const pageHeight = (contentBottom(doc, shown) + MARGIN) * aspect * 100
  // Where each control comes when the screen stacks (phones): read top to
  // bottom, left to right across a row — the order the design is read in.
  const reading = readingOrder(shown)
  const order = new Map(reading.map((n, i) => [n.id, i]))
  // A read-only screen flows: with no boxes, the designed heights would be
  // gaps — its rows stay, each as tall as its words.
  const flows = doc.layout === 'flow' || readOnly
  const flowGaps = flows ? flowRows(reading) : null
  const fieldNodes = inputNodes(doc)
  // A screen with no fields of its own (a list screen) has nothing to save —
  // and no sheet: its list is the card (factory.css, --bare).
  const hasFields = fieldNodes.length > 0
  // A form inside another has no footer of its own: the host's Save saves it.
  // Nor has a read-only one: there is nothing to save.
  const footer = !ctrl.embedded && !readOnly
  const status = hasFields && footer ? <SaveStatus ctrl={ctrl} /> : null
  // Nor a <form> of its own — one form inside another is not valid HTML.
  const Page = ctrl.embedded ? 'div' : 'form'
  // Tabs open any step with a click: no Back / Next under them, and the
  // screen keeps its ordinary footer.
  const steppers = ctrl.steps.nodes.filter((n) => !isTabs(n))
  // A list that grows with its rows, or a panel of buttons (wrapping on a
  // narrow screen) — its screen's one control: the page is as tall as it is,
  // rather than it scrolling or spilling out of a fixed box.
  const only = shown.length === 1 ? shown[0] : null
  const grows = Boolean(only && ((only.type === 'list' && only.props && only.props.grow) || only.type === 'buttons' || only.type === 'feed' || only.type === 'details'))
  // A LIST THAT READS ITS ROWS BESIDE IT (openIn 'side'): the screen and the
  // open row's screen side by side. Decided by the document, not by whether a
  // row is open — the screen never remounts (and loses its scroll) on a click.
  const splits = doc.nodes.some((n) => n.type === 'list' && n.props && n.props.openIn === 'side')
  const sidePopup = ctrl.popup && ctrl.popup.side ? ctrl.popup : null
  // Another row clicked while one is open beside the list: unsaved changes
  // in it are asked about first (the host knows; FactoryScreen in pages.jsx).
  const leaving = (node, then) => () => {
    if (sidePopup && node.props.openIn === 'side' && canLeavePopup && !canLeavePopup()) return undefined
    return then()
  }

  const screen = (
    <div
      className={'xeplr-factory-screen' + (hasFields ? '' : ' xeplr-factory-screen--bare') + (readOnly ? ' xeplr-factory-screen--read' : '') + (ctrl.embedded ? ' xeplr-factory-screen--embedded' : '') + (className ? ' ' + className : '')}
      style={{ maxWidth: doc.width, '--xf-margin': `${MARGIN * 100}%`, ...screenStyle(doc), ...style }}
    >
      <Page
        className={'xeplr-factory-page' + (grows ? ' xeplr-factory-page--grows' : '') + (flows ? ' xeplr-factory-page--flow' : '')}
        style={{ '--xf-page-h': `${pageHeight}cqw` }}
        // Never a submit: Enter posts nothing and saves nothing. Save is a button.
        {...(ctrl.embedded ? { role: 'group' } : { onSubmit: (e) => e.preventDefault(), noValidate: true })}
        aria-label={doc.name}
      >
        {[...shown].sort((a, b) => (a.z || 0) - (b.z || 0)).map((node) => (
          <div
            key={node.id}
            className={`xeplr-factory-node xeplr-factory-node--${node.type}`}
            style={{
              '--xf-x': `${node.x * 100}%`,
              '--xf-y': `${node.y * aspect * 100}cqw`,
              '--xf-w': `${node.w * 100}%`,
              '--xf-h': `${node.h * aspect * 100}cqw`,
              '--xf-order': order.get(node.id),
              ...(flowGaps ? flowGaps.get(node.id) : null)
            }}
          >
            <ControlView
              node={node}
              mode="live"
              readOnly={readOnly}
              disabled={readOnly}
              value={node.props?.name ? ctrl.values[node.props.name] : undefined}
              error={node.props?.name ? ctrl.errors[node.props.name] : undefined}
              options={CHOICE_TYPES.includes(node.type) ? (ctrl.choicesFor || ctrl.optionsFor)(node) : optionsSourceOf(node) ? ctrl.optionsFor(node) : undefined}
              upload={node.type === 'file' ? ctrl.upload : undefined}
              suggest={node.type === 'autocomplete' && ctrl.suggestFor ? ctrl.suggestFor(node) : undefined}
              onPick={node.type === 'autocomplete' && ctrl.pickSuggestion ? (s) => ctrl.pickSuggestion(node, s) : undefined}
              addNew={(node.type === 'dropdown' || node.type === 'autocomplete') && ctrl.addNewFor ? { items: ctrl.addNewFor(node), onAdd: (item) => ctrl.startAdd(node, item) } : undefined}
              readFile={node.type === 'file' ? ctrl.readFile : undefined}
              fold={ctrl.folds && ctrl.folds.has(node) ? { open: ctrl.folds.isOpen(node), toggle: () => ctrl.folds.toggle(node) } : undefined}
              rows={node.type === 'table' && ctrl.rowsFor ? ctrl.rowsFor(node) : undefined}
              stepper={node.type === 'stepper' ? {
                active: ctrl.steps.active(node.id),
                isDisabled: (i) => ctrl.steps.isDisabled(node.id, i),
                onStep: (i) => ctrl.steps.go(node.id, i, 'jump')
              } : undefined}
              onChange={(raw) => ctrl.setValue(node, raw)}
              onBlur={() => ctrl.touch(node)}
              list={node.type === 'list' ? {
                doc,
                list: ctrl.listFor(node),
                fieldNodes: ctrl.fieldsFor(node),
                optionsFor: ctrl.optionsFor,
                currentId: ctrl.recordId,
                recordKey: ctrl.recordKey,
                canDelete: ctrl.canDelete,
                readOnly,
                extraActions: ctrl.actionsFor ? ctrl.actionsFor(node) : [],
                // Rows a function works out: what they are narrowed to, a
                // cell's hover box, and a row opened at one part of it.
                query: ctrl.listQuery,
                rowDetails: ctrl.rowDetails,
                // A row's "…" entries that run a function, pressed on that row.
                rowPanel: ctrl.rowButtonsFor && !readOnly ? (row) => ctrl.rowButtonsFor(node, row) : null,
                onOpen: (rec, where) => leaving(node, () => ctrl.openEditor(node, rec, where))(),
                // The row open beside the list (openIn 'side'), marked in it.
                openId: ctrl.openRowFor ? ctrl.openRowFor(node) : null,
                // A list with an edit screen opens it in a popup; one on a form
                // opens the row in the form's own fields.
                // A list on the form itself swaps the record in the fields — so
                // unsaved changes to the one showing are asked about first.
                onEdit: (rec) => (node.props.editScreen ? leaving(node, () => ctrl.openEditor(node, rec))() : (ctrl.confirmDiscard() && ctrl.openRecord(rec))),
                // eslint-disable-next-line no-alert
                onDelete: (rec) => ctrl.deleteRecord(node, rec).catch((err) => window.alert(err.message || 'Could not delete')),
                onNew: readOnly ? null : () => (node.props.editScreen ? ctrl.openEditor(node, null) : (ctrl.confirmDiscard() && ctrl.newRecord())),
                // Add several: the edit screen's fields as a grid (bulkAdd).
                bulk: node.props.bulkAdd && ctrl.bulkFor && !readOnly ? ctrl.bulkFor(node) : undefined
              } : undefined}
              // A form inside this one: the page draws it (renderSubform).
              subform={node.type === 'subform' ? { sub: ctrl.subformFor(node), render: renderSubform } : undefined}
              buttons={node.type === 'buttons' && ctrl.buttonsFor ? ctrl.buttonsFor(node) : undefined}
              details={node.type === 'details' && ctrl.detailsFor ? { ...ctrl.detailsFor(node), rowPanel: ctrl.detailsButtonsFor && node.props && Array.isArray(node.props.rowButtons) && node.props.rowButtons.length ? ctrl.detailsButtonsFor(node) : null } : undefined}
              tiles={node.type === 'tiles' && ctrl.tilesFor ? ctrl.tilesFor(node) : undefined}
              recording={node.type === 'recorder' && ctrl.recorderFor ? ctrl.recorderFor(node) : undefined}
              feed={node.type === 'feed' && ctrl.feedFor ? { ...ctrl.feedFor(node), readFile: ctrl.readFile, entryPanel: ctrl.entryButtonsFor ? (entry) => ctrl.entryButtonsFor(node, entry) : null } : undefined}
            />
          </div>
        ))}
      </Page>
      {steppers.map((node, i) => {
        const last = i === steppers.length - 1
        return (
          // An embedded form keeps its Back and Next; only Save is the host's.
          <StepNav key={node.id} ctrl={ctrl} node={node} status={last && !readOnly ? status : null}>
            {last && footer && (hasFields || ctrl.doneLabel) && <SaveButtons ctrl={ctrl} />}
          </StepNav>
        )
      })}
      {footer && !steppers.length && (hasFields || ctrl.doneLabel || footerPanels.length > 0) && (
        <div className="xeplr-factory-footer">
          {footerPanels.map((n) => (
            <div key={n.id} className="xeplr-factory-footer-buttons">
              <ButtonsView node={n} panel={ctrl.buttonsFor ? ctrl.buttonsFor(n) : undefined} />
            </div>
          ))}
          <div className="xeplr-factory-footer-mid">{status}</div>
          {(hasFields || ctrl.doneLabel) && <SaveButtons ctrl={ctrl} />}
        </div>
      )}
      {ctrl.popup && !ctrl.popup.side && renderPopup && renderPopup(ctrl.popup, ctrl)}
      {ctrl.adding && renderCreator && renderCreator(ctrl.adding, ctrl)}
    </div>
  )
  if (!splits) return screen
  return (
    <div className={'xeplr-factory-split' + (sidePopup ? ' is-open' : '')}>
      <div className="xeplr-factory-split-main">{screen}</div>
      {sidePopup && renderPopup && renderPopup(sidePopup, ctrl)}
    </div>
  )
}

/**
 * A flowing screen keeps the design's rows: controls placed side by side stay
 * on one line, each with the room to its left as a margin, and the last of a
 * row takes up the rest of the line, so the next row starts on a line of its
 * own (factory.css, .xeplr-factory-page--flow). Rows as readingOrder reads them.
 */
function flowRows(reading) {
  const gaps = new Map()
  let rowY = null
  let end = 0
  let last = null
  const close = () => { if (last) gaps.get(last.id)['--xf-mr'] = `${Math.max(0, 1 - end) * 100}%` }
  for (const n of reading) {
    if (rowY === null || Math.abs(n.y - rowY) > 0.02) { close(); rowY = n.y; end = 0 }
    gaps.set(n.id, { '--xf-ml': `${Math.max(0, n.x - end) * 100}%`, '--xf-mr': '0%' })
    end = Math.max(end, n.x + n.w)
    last = n
  }
  close()
  return gaps
}
