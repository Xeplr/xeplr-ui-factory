import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CONTROLS, CHOICE_TYPES } from './controls.js'
import { inputNodes, nodesForSteps, steppers, stepsOf, stepOf, resolveStep, reachableStep, nextOpenStep } from './document.js'
import { validateDocument } from './validateDocument.js'
import { initialValues, parseInput, saveState, fieldError, optionValue, recordValues, listSource, resolveBinding } from './values.js'
import { hookMethod } from './hooks.js'
import { useUrlSteps, useUrlListQuery, useUrlOpen } from './useUrlPlaces.js'
import { openableScreens } from './urlState.js'
import { buttonShown, buttonDisabled, buttonPressed, fieldOptionsOf } from './buttons.js'
import { rowMenuButtons, withPick } from './listRows.js'
import { downloadOf, saveDownload, downloadQuery } from './download.js'
import { entryButtonsOf } from './feed.js'
import { tilesOf } from './tiles.js'
import { resolveRange, rangePresets, dayOf } from './listRange.js'
import { suggestionsOf, shouldSuggest, pickValues, MAX_SUGGEST_QUERY, isTagField } from './suggest.js'
import { useRequestSlots } from './useRequestSlots.js'
import { useFeeds } from './useFeeds.js'
import { useRecordDetails } from './useRecordDetails.js'
import { filterOf, narrowOptions, clearStale, dependsValues, optionsSourceOf } from './dependent.js'
import { isGone, GONE_TEXT } from './gone.js'
import { addNewItems, addParamsOf, madeValue, suggestionFor } from './addNew.js'
import { foldsOf, foldOpen, foldedIds, foldKey } from './fold.js'
import { fieldShown } from './shownWhen.js'

// A saved screen, running. No JSX — designs/ScreenSample.jsx draws it.
//
// ── SAVED BY A BUTTON, OVER AJAX — NEVER A FORM SUBMIT ───────────────────
// Nothing is written while the person types. Changes are held in the form
// ("Unsaved changes") until they press Save, which makes ONE AJAX call to the
// host's onSave. There is no <form> post and no page reload — and no
// background save either: a half-typed record never lands in the table. The
// first save of a new record creates it (the host hands back its id); every
// save after that updates the same record. Leaving with unsaved changes asks
// first (Cancel, the popup's ×, closing the tab).
//
// ── THE DATABASE IS THE HOST'S ───────────────────────────────────────────
// Everything that reads or writes data is a call the host supplies:
//   onSave(values, { id, source, screen, document })   → the saved record (with its id)
//   fetchRecords({ source, screen, node })             → rows, for a list
//   onDelete({ id, source, screen, record })
//   fetchOptions({ table, node })              → [{ id, name }], for a table dropdown
//   fetchFieldOptions({ screen, field, node }) → [{ id, name }], for a choice whose data.source is "function"
//   uploadFile(file, { screen, field, node })  → { path } — a file field's upload
//
// ── LIST → EDIT IN A POPUP ───────────────────────────────────────────────
// A list whose `editScreen` names another screen opens that screen in a popup
// for Edit and New. The screen comes from `screens` ({ id → document }) or the
// host's `loadScreen(id)`. The list refreshes as the popup saves.
//
// ── A FORM INSIDE THIS ONE (subform) ─────────────────────────────────────
// A `subform` node draws another published form inline, saving into its own
// table. The view renders it as a second useFactoryScreen with `link` (the
// field on it pointing back here) and `onReady`, through which it hands this
// one a handle: validate / dirty / save. One Save writes THIS record first —
// so a new one has an id — then every subform with changes, with that id in
// its link field. An untouched subform is not saved: it is one optional
// record, and an empty one is not worth a row.

/**
 * @param document      a valid screen document
 * @param record        the record to open, e.g. { id: 7, firstName: 'Ada' } — omit for a new one
 * @param recordKey     the id field on a record (default 'id')
 * @param onSave        async (values, { id, source, document }) → saved record | void
 * @param fetchOptions  async ({ table, node }) → [{ id, name }]
 * @param fetchFieldOptions  async ({ screen, field, node, signal }) → [{ id, name }] — a choice fed by a function (data.source "function")
 * @param onOpenRecord  ({ screen, id, record, source, link? }) → void — where a list whose "Opens in" is a page sends Edit / New; `link` is a row's address when the list's openLink names one
 * @param onDone        () → void — a page's "Done": back to wherever the person came from
 * @param uploadFile    async (file, { screen, field, node }) → { path } — what a file field saves
 * @param fileUrl       (path) → the address an attached file is read back from
 * @param fetchRecords  async ({ source, node }) → records, for lists
 * @param onDelete      async ({ id, source, record }) → void
 * @param onChange      (values) → void — every change, before any save
 * @param fetchRecord   async ({ screen, id }) → record — Edit loads the record fresh (through the server's get hooks)
 * @param screens       { id → document } — screens a list's Edit / New can open
 * @param loadScreen    async (id) → document — for screens not in `screens`
 * @param onDirtyChange (dirty) → void — whether there are unsaved changes, as that changes
 * @param controls      the control registry (default: the built-ins)
 * @param hooks         a FactoryHooks (or an object with some of its methods) — get / save / delete / actions
 * @param fetchRows     async ({ screen, node, q, filter, pick, kpi, from, to, id }) → { rows, counts, kpis, pick } — a list whose rows a function works out (rowsFrom)
 * @param fetchDownload async ({ screen, node, q, filter, pick, kpi, from, to }) → { filename, contentType, base64 } — a list's Download (props.download)
 * @param saveFile      async ({ filename, contentType, bytes }) — how a download is kept on a phone (the web saves it itself)
 * @param suggest       async ({ screen, node, q }) → [{ value, label, sub?, image?, fill? }] — an autocomplete's suggestions (suggestFrom)
 * @param uploadLink    async ({ screen, node, contentType, bytes, signal }) → { url, method?, headers?, key? } — a signed link a recorder sends its whole video to (uploadFrom)
 * @param fetchDetails  async ({ screen, node, id, more }) → { sections, more } — a details panel's sections for this record (detailsFrom)
 * @param fetchFeed     async ({ screen, node, id }) → { entries } — a feed's comments and history for this record (entriesFrom)
 * @param fetchRowDetails async ({ screen, node, column, id }) → [{ text, sub?, at?, open? }] — an activity cell's hover box
 * @param pressButton   async ({ screen, button, id, note, files, values }) → { message } — a button's press, run on the server
 * @param buttonOptions async ({ screen, button, id, field }) → [{ id, label, sub?, image? }] — what a button's checklist offers for this record
 * @param uploadButtonFile async (file, { screen, button }) → { path } — a file a button's `ask.file` takes, stored before the press
 * @param readFile      async (path) → Blob — an attached file's bytes: a picture's preview (no preview without it)
 * @param onButtonDone  ({ button, result, record }) → void — after a press: the host reloads what it shows
 * @param reloadKey     anything — when it changes, every list reloads (the host heard something changed)
 * @param urlKey        where the open step of each stepper lives in the URL (`<urlKey>Steps`),
 *                      so a refresh or a shared link lands on the same step. Omitted → in memory.
 */
/**
 * @param params  what this screen was CALLED WITH — { name: value } for the
 *   inputs it declares. A flow's Screen step supplies them; somebody opening
 *   the form from a list supplies nothing. A field whose default is
 *   `{params.x}` is filled from here, and left empty (for the person to fill
 *   in) when nobody said.
 * @param previous  in a flow, what the screens before this one saved, by
 *   screen key: { department_edit: { values: { id, name, … } } }. A field
 *   whose default is `{previous.department_edit.values.name}` is filled from
 *   here — empty when that screen was not on this run's path.
 */
/** How long typing in a list's search pauses before it asks. */
const SEARCH_PAUSE_MS = 250

export function useFactoryScreen({
  document: doc, record, recordKey = 'id', onSave, fetchOptions, fetchFieldOptions, fetchRecords, fetchRecord, onDelete, onChange, screens, loadScreen, hooks, uploadFile, fileUrl, readFile,
  onOpenRecord, onDone, onDirtyChange, params, urlKey, previous,
  fetchRows, fetchDownload, saveFile, fetchRowDetails, pressButton, uploadButtonFile, buttonOptions, onButtonDone, reloadKey,
  suggest, link, onReady, fetchFeed, fetchDetails,
  menu, onNavigate, creators, recording, uploadLink, readOnly = false,
  controls = CONTROLS
} = {}) {
  // READ-ONLY: for someone who may only look. Nothing is typed, saved, added
  // or deleted here; the designs draw the fields as words (ScreenSample).
  // The server is still what refuses a save — this only stops offering one.
  const readOnlyRef = useRef(readOnly); readOnlyRef.current = Boolean(readOnly)
  const check = useMemo(() => validateDocument(doc, controls), [doc, controls])
  // EMBEDDED AS A SUBFORM: `link` is the field pointing back at the record
  // this sits in. It is never shown and never asked for — the host fills it
  // in on save — so it is left out of what is checked here, and a form
  // without that field is a mistake said out loud, not a record saved
  // belonging to nothing.
  const embedded = Boolean(link)
  const checkDoc = useMemo(
    () => (embedded && check.ok ? { ...doc, nodes: doc.nodes.filter((n) => !(n.props && n.props.name === link)) } : doc),
    [doc, link, embedded, check.ok]
  )
  const linkError = embedded && check.ok && !inputNodes(doc, controls).some((n) => n.props.name === link)
    ? { path: '', message: `"${doc.name || doc.id}" has no field "${link}" — add it, or change "Linked by" on the form this is placed in` }
    : null
  // Read at call time, so a new hooks object never re-runs loads by itself.
  const hooksRef = useRef(hooks); hooksRef.current = hooks
  const hook = (name) => hookMethod(hooksRef.current, name)
  const inputs = useMemo(() => (check.ok ? inputNodes(doc, controls) : []), [doc, controls, check.ok])

  // A LIST SCREEN has no fields of its own; what its columns mean — that
  // `department` is a dropdown whose 2 reads "Finance" — lives on the screen it
  // edits in. Those fields are borrowed for display, and their table options
  // loaded alongside this screen's own.
  //
  // An edit screen not passed in `screens` is fetched with loadScreen as soon
  // as the list shows — not when Edit is first pressed — or the list's columns
  // would show stored values ("in_progress") until then.
  const [loadedScreens, setLoadedScreens] = useState({})
  const knownScreens = useMemo(() => ({ ...loadedScreens, ...(screens || {}) }), [loadedScreens, screens])
  //
  // A SUB-TABLE on a form — this notification's lines — borrows the same way,
  // though the form has fields: its rows are another table's, so the form's
  // own fields say nothing about its columns.
  const borrows = (n) => n.type === 'list' && n.props.editScreen &&
    (!inputs.length || (n.props.source && n.props.source !== doc.source))
  const editScreenIds = check.ok
    ? [...new Set(doc.nodes.filter(borrows).map((n) => n.props.editScreen))].join('|')
    : ''
  useEffect(() => {
    if (!editScreenIds || !loadScreen) return undefined
    let cancelled = false
    editScreenIds.split('|').filter((id) => !(screens && screens[id])).forEach((id) => {
      loadScreen(id).then(
        (found) => { if (!cancelled && found) setLoadedScreens((m) => (m[id] ? m : { ...m, [id]: found })) },
        () => { /* shown when Edit is pressed, where the person is looking */ }
      )
    })
    return () => { cancelled = true }
  }, [editScreenIds])                                          // eslint-disable-line react-hooks/exhaustive-deps

  const fieldsFor = useCallback((node) => {
    if (!node || !borrows(node)) return inputs
    const editDoc = knownScreens[node.props.editScreen]
    if (!editDoc || !validateDocument(editDoc, controls).ok) return []
    // A table's options are kept by control id: a borrowed dropdown on a table
    // with the id of one of this form's own would read (or overwrite) that
    // one's. Left out — its column shows the stored value. A checkbox or a
    // fixed list needs nothing loaded, so it is kept whatever its id.
    const own = new Set(inputs.map((n) => n.id))
    return inputNodes(editDoc, controls).filter((n) => !(own.has(n.id) && n.props.data?.source === 'table'))
  }, [inputs, knownScreens, controls, doc])                   // eslint-disable-line react-hooks/exhaustive-deps
  const optionNodes = useMemo(() => {
    if (!check.ok) return []
    const borrowed = doc.nodes.filter(borrows).flatMap((n) => fieldsFor(n))
    return [...inputs, ...borrowed]
  }, [check.ok, doc, inputs, fieldsFor])                      // eslint-disable-line react-hooks/exhaustive-deps
  const source = check.ok ? doc.source || null : null

  // WHAT IT WAS CALLED WITH, then what was actually saved: a record being
  // reopened wins, because the row is the truth once there is one.
  const startValues = useCallback(
    (rec) => (rec
      ? { ...initialValues(doc, params || {}, controls, previous), ...recordValues(doc, rec, controls) }
      : initialValues(doc, params || {}, controls, previous)),
    [doc, controls, params, previous]
  )

  const [values, setValues] = useState(() => (check.ok ? startValues(record) : {}))
  const [recordId, setRecordId] = useState(() => (record ? record[recordKey] ?? null : null))
  const [touched, setTouched] = useState(() => new Set())
  const [status, setStatus] = useState('idle')    // idle | pending (unsaved changes) | saving | saved | incomplete | invalid | error
  const [saveError, setSaveError] = useState(null)
  const [savedAt, setSavedAt] = useState(null)
  const [listVersion, setListVersion] = useState(0)
  // Messages the SERVER put on fields — a hook's reject, a rule only it knows.
  // Shown like the form's own, and cleared as soon as that field is changed.
  const [serverErrors, setServerErrors] = useState({})

  // UNSAVED CHANGES: every change bumps `changes`; a save records which count
  // it wrote. A change made while a save was on the wire stays unsaved.
  const changes = useRef(0)
  const savedChanges = useRef(0)
  const [dirty, setDirtyState] = useState(false)
  const onDirtyRef = useRef(onDirtyChange); onDirtyRef.current = onDirtyChange
  const setDirty = useCallback((d) => {
    setDirtyState((was) => { if (was !== d) onDirtyRef.current?.(d); return d })
  }, [])

  // Latest of everything a save needs, read at the moment it runs.
  const live = useRef({})
  live.current = { doc, checkDoc, values, recordId, touched, source, onSave, controls, recordKey }

  // ── options for table dropdowns, fetched once per table ───────────────
  const [options, setOptions] = useState({})   // node id → { loading, items, error }
  // Bumped when "＋ New" has added a row: the options are read again with it.
  const [optionsVersion, setOptionsVersion] = useState(0)
  const fetchOptionsRef = useRef(fetchOptions); fetchOptionsRef.current = fetchOptions
  const fetchFieldOptionsRef = useRef(fetchFieldOptions); fetchFieldOptionsRef.current = fetchFieldOptions
  // Requests that live in one place (an autocomplete, a hover box, a
  // checklist): a newer one aborts the one before; leaving aborts them all.
  const requests = useRequestSlots()
  useEffect(() => {
    let cancelled = false
    // Aborted when the options asked for change, or the screen goes away.
    const asking = new AbortController()
    const tableNodes = optionNodes.filter((n) => CHOICE_TYPES.includes(n.type) && n.props.data?.source === 'table')
    // A choice whose options a server function works out (data.source
    // "function"), asked once per field: the screen's key and the field's
    // name, never the function — the server reads that from the screen.
    // One that depends on other fields (dependsOn) is asked by the effect below.
    // A text field's insertValues (the {{values}} it may hold) is asked the same way.
    const fedNodes = optionNodes.filter((n) => { const src = optionsSourceOf(n); return src && !src.dependsOn.length })
    if (!tableNodes.length && !fedNodes.length) { setOptions((o) => keepDependent(o)); return undefined }
    setOptions((o) => ({ ...keepDependent(o), ...Object.fromEntries(tableNodes.concat(fedNodes).map((n) => [n.id, { loading: true, items: [], error: null }])) }))
    fedNodes.forEach((n) => {
      const ask = fetchFieldOptionsRef.current
      const run = ask
        ? Promise.resolve().then(() => ask({ screen: doc.id, field: n.props.name, node: n, signal: asking.signal }))
        : Promise.reject(new Error(`No fetchFieldOptions was provided to read the options of "${n.props.name}"`))
      run
        .then((rows) => { if (!cancelled) setOptions((o) => ({ ...o, [n.id]: { loading: false, items: fieldOptionsOf(rows), error: null } })) })
        .catch((err) => { if (!cancelled) setOptions((o) => ({ ...o, [n.id]: { loading: false, items: [], error: err.message || 'Could not load options' } })) })
    })
    // Once per table — and per column a dependent dropdown narrows it by
    // (filterBy), which comes with the rows: `{ table, with: 'failure_type_id' }`.
    const byTable = new Map()
    tableNodes.forEach((n) => {
      const t = n.props.data.table
      const by = filterOf(n)
      const key = by ? `${t}\u0000${by.column}` : t
      if (!byTable.has(key)) byTable.set(key, { table: t, with: by ? by.column : undefined, nodes: [] })
      byTable.get(key).nodes.push(n)
    })
    byTable.forEach(({ table, with: column, nodes }) => {
      const run = fetchOptionsRef.current
        ? Promise.resolve().then(() => fetchOptionsRef.current(column ? { table, with: column, node: nodes[0], signal: asking.signal } : { table, node: nodes[0], signal: asking.signal }))
        : Promise.reject(new Error(`No fetchOptions was provided to read "${table}"`))
      run
        .then((rows) => {
          const items = normaliseOptions(rows, column)
          if (!cancelled) setOptions((o) => ({ ...o, ...Object.fromEntries(nodes.map((n) => [n.id, { loading: false, items, error: null }])) }))
        })
        .catch((err) => {
          if (!cancelled) setOptions((o) => ({ ...o, ...Object.fromEntries(nodes.map((n) => [n.id, { loading: false, items: [], error: err.message || 'Could not load options' }])) }))
        })
    })
    return () => { cancelled = true; asking.abort() }
  }, [optionNodes, optionsVersion])

  // A CHOICE FED BY A FUNCTION THAT DEPENDS ON OTHER FIELDS (dependsOn): asked
  // with those fields' values, again whenever one changes — the request
  // before is aborted. While one is blank there is nothing to offer.
  const dependentNodes = useMemo(() => optionNodes.filter((n) => { const src = optionsSourceOf(n); return src && src.dependsOn.length }), [optionNodes])
  const dependentIds = useMemo(() => new Set(dependentNodes.map((n) => n.id)), [dependentNodes])
  // The other effect's reset keeps these: they are this effect's to set.
  const keepDependent = (o) => Object.fromEntries(Object.entries(o).filter(([id]) => dependentIds.has(id)))
  const dependsKey = JSON.stringify(dependentNodes.map((n) => [n.id, dependsValues(n, values)]))
  // Per field: what it was last asked with, and that request — so a change
  // asks again only the fields that depend on it, aborting only their requests.
  const dependentAsked = useRef(new Map())   // node id → { key, ctl }
  useEffect(() => {
    const asked = dependentAsked.current
    const live = new Set(dependentNodes.map((n) => n.id))
    asked.forEach((a, id) => { if (!live.has(id)) { a.ctl.abort(); asked.delete(id) } })
    dependentNodes.forEach((n) => {
      const given = dependsValues(n, values)
      const key = JSON.stringify([given, optionsVersion])
      const before = asked.get(n.id)
      if (before && before.key === key) return
      if (before) before.ctl.abort()
      const ctl = new AbortController()
      asked.set(n.id, { key, ctl })
      if (!given) { setOptions((o) => ({ ...o, [n.id]: { loading: false, items: [], error: null } })); return }
      setOptions((o) => ({ ...o, [n.id]: { loading: true, items: (o[n.id] && o[n.id].items) || [], error: null } }))
      const ask = fetchFieldOptionsRef.current
      const run = ask
        ? Promise.resolve().then(() => ask({ screen: doc.id, field: n.props.name, node: n, values: given, signal: ctl.signal }))
        : Promise.reject(new Error(`No fetchFieldOptions was provided to read the options of "${n.props.name}"`))
      run
        .then((rows) => { if (!ctl.signal.aborted) setOptions((o) => ({ ...o, [n.id]: { loading: false, items: fieldOptionsOf(rows), error: null } })) })
        .catch((err) => { if (!ctl.signal.aborted) setOptions((o) => ({ ...o, [n.id]: { loading: false, items: [], error: err.message || 'Could not load options' } })) })
    })
  }, [dependentNodes, dependsKey, optionsVersion]) // eslint-disable-line react-hooks/exhaustive-deps
  // Leaving the screen stops them all.
  useEffect(() => () => { dependentAsked.current.forEach((a) => a.ctl.abort()); dependentAsked.current.clear() }, [])

  // ── steps ─────────────────────────────────────────────────────────────
  // A stepper shows one step at a time. Which step each is open at lives here;
  // the fields of the steps not showing are still filled in, still checked and
  // still saved — a step is what the person sees, not a separate form.
  const [openSteps, setOpenSteps] = useUrlSteps(urlKey)
  // Steps the app has switched off — { stepper id: [index, …] }. A screen may
  // have branches; which of them apply is the app's to say, from its hooks.
  const [disabledSteps, setDisabledSteps] = useState({})
  const stepperNodes = useMemo(() => (check.ok ? steppers(doc, controls) : []), [check.ok, doc, controls])
  // A field filled in by whoever opened the screen — its default is
  // {params.x} and x was given (the order a new task belongs to) — is not
  // shown: the person never has to know, or change, which order it is.
  const givenParam = (n) => {
    const m = n.props && typeof n.props.default === 'string' ? /^\{params\.([A-Za-z_][\w]*)\}$/.exec(n.props.default) : null
    return Boolean(m && params && params[m[1]] !== undefined && params[m[1]] !== null && params[m[1]] !== '')
  }
  // FOLDING HEADINGS (fold.js): a label whose `folds` names controls opens and
  // closes them; what the person left is kept in the browser by screen and
  // heading (a phone keeps it while the screen is open).
  const [foldKept, setFoldKept] = useState({})
  const foldStore = typeof window !== 'undefined' && window.localStorage ? window.localStorage : null
  const keptFold = (node) => {
    if (node.id in foldKept) return foldKept[node.id]
    try { const v = foldStore && doc ? foldStore.getItem(foldKey(doc.id, node.id)) : null; return v === '1' ? true : v === '0' ? false : undefined } catch (e) { return undefined }
  }
  const isFoldOpen = (node) => foldOpen(node, keptFold(node))
  const folds = {
    has: (node) => Boolean(foldsOf(node)),
    isOpen: isFoldOpen,
    toggle: (node) => {
      const next = !isFoldOpen(node)
      setFoldKept((k) => ({ ...k, [node.id]: next }))
      try { if (foldStore && doc) foldStore.setItem(foldKey(doc.id, node.id), next ? '1' : '0') } catch (e) { /* private mode: kept while open */ }
    }
  }
  const visibleNodes = useMemo(
    () => {
      if (!check.ok) return []
      const shut = foldedIds(doc.nodes, isFoldOpen)
      // A field shown only when it applies (shownWhen.js): its `when` on the values, a lone choice.
      const optionsOf = (n) => (n.props && n.props.data && n.props.data.source === 'static' ? { loading: false, items: n.props.data.options } : options[n.id])
      return nodesForSteps(doc, openSteps, controls).filter((n) => !(embedded && n.props && n.props.name === link) && !givenParam(n) && !(n.props && n.props.hidden === true) && !shut.has(n.id) && fieldShown(n, values, optionsOf(n)))
    },
    [check.ok, doc, openSteps, controls, embedded, link, params, foldKept, values, options] // eslint-disable-line react-hooks/exhaustive-deps
  )

  // A screen whose steps changed under it (a field moved to another step, a
  // step removed) must not stay open at a step that is gone. Steppers this
  // document does not have are left alone: a screen still loading has none,
  // and dropping them would lose the step a link was opened at.
  useEffect(() => {
    setOpenSteps((open) => {
      const next = { ...open }
      stepperNodes.forEach((n) => {
        const count = stepsOf(n).length
        const at = Number.isInteger(open[n.id]) ? open[n.id] : 0
        next[n.id] = Math.min(Math.max(at, 0), Math.max(count - 1, 0))
      })
      return next
    })
  }, [stepperNodes, setOpenSteps])

  const stepControl = useMemo(() => {
    const at = (id) => (Number.isInteger(openSteps[id]) ? openSteps[id] : 0)
    const only = () => (stepperNodes.length === 1 ? stepperNodes[0].id : null)
    const nodeFor = (id) => stepperNodes.find((n) => n.id === id) || stepperNodes[0] || null
    const lastOf = (id) => stepsOf(nodeFor(id)).length - 1
    /** A step named by its key ("planning"), its label, or its number from 0. */
    const indexOf = (id, which) => resolveStep(stepsOf(nodeFor(id)), which)
    const offList = (id) => disabledSteps[id] || []
    const isOff = (id, index) => offList(id).includes(index)
    const reachable = (id, index, direction) => reachableStep(lastOf(id) + 1, index, offList(id), direction, at(id))
    const setOff = (id, list) => setDisabledSteps((d) => ({ ...d, [id || only()]: list }))

    const control = {
      nodes: stepperNodes,
      active: at,
      count: (id) => stepsOf(nodeFor(id)).length,
      labels: (id) => stepsOf(nodeFor(id)),
      indexOf,
      /** Is this step switched off — shown, but not one you can be on? */
      isDisabled: (id, index) => isOff(id, index),
      disabled: (id) => (disabledSteps[id || only()] || []).slice(),
      /**
       * Switch steps off (a key, a number, or a list of them). A step that is
       * off cannot be reached by Next, Back or a click, and Next passes over
       * it. Switching off the step someone is on moves them to the nearest one
       * that is open.
       */
      disable: (which, id) => {
        const on = id || only()
        if (!on) return []
        const add = (Array.isArray(which) ? which : [which]).map((w) => indexOf(on, w)).filter((i) => i >= 0)
        const next = [...new Set([...(disabledSteps[on] || []), ...add])]
        setOff(on, next)
        return next
      },
      /** Switch them back on. No arguments switches every step of it back on. */
      enable: (which, id) => {
        const on = id || only()
        if (!on) return []
        if (which === undefined) { setOff(on, []); return [] }
        const drop = (Array.isArray(which) ? which : [which]).map((w) => indexOf(on, w))
        const next = (disabledSteps[on] || []).filter((i) => !drop.includes(i))
        setOff(on, next)
        return next
      },
      /**
       * Move, if the app's `step` hook lets it: false keeps the person where
       * they are, a number sends them somewhere else. The hook runs for Next,
       * Back and a click on the bar alike, so a rule cannot be walked around.
       */
      go: async (id, index, direction) => {
        const on = id || only()
        const from = at(on)
        const way = direction || (index > from ? 'next' : 'back')
        const to = reachable(on, indexOf(on, index), way)
        if (to === from) return from
        const decide = hookMethod(hooksRef.current, 'step')
        const answer = await decide({
          from,
          to,
          direction: way,
          values: live.current.values,
          stepper: on,
          screen: doc.id,
          document: doc,
          // What the hook can DO from here: send them somewhere, or say which
          // steps this answer makes beside the point.
          steps: control,
          go: (where) => control.go(on, where, 'jump'),
          disable: (which) => control.disable(which, on),
          enable: (which) => control.enable(which, on)
        })
        if (answer === false) return from
        const asked = Number.isInteger(answer) || typeof answer === 'string' ? indexOf(on, answer) : to
        const where = reachable(on, asked >= 0 ? asked : to, way)
        setOpenSteps((o) => ({ ...o, [on]: where }))
        return where
      },
      /** The next step in this direction that is open, for Back and Next. */
      nextOpen: (id, direction) => {
        const on = id || only()
        return nextOpenStep(lastOf(on) + 1, at(on), offList(on), direction)
      },
      /** The fields on this step, so Next can hold at a step that is not filled in. */
      fieldsOn: (id, index) => inputNodes(doc, controls).filter((n) => {
        const step = stepOf(n)
        return step && step.of === (id || only()) && step.index === index
      })
    }
    return control
  }, [stepperNodes, openSteps, setOpenSteps, disabledSteps, doc, controls])

  live.current.steps = stepControl

  // A step that is switched off cannot be the one showing.
  useEffect(() => {
    stepperNodes.forEach((n) => {
      if (stepControl.isDisabled(n.id, stepControl.active(n.id))) stepControl.go(n.id, stepControl.active(n.id) + 1, 'next')
    })
  }, [stepperNodes, stepControl])

  // ── a file field's upload ─────────────────────────────────────────────
  const uploadRef = useRef(uploadFile); uploadRef.current = uploadFile
  const upload = useCallback(async (file, node) => {
    if (!uploadRef.current) throw new Error('No uploadFile was provided, so a file cannot be attached')
    const out = await uploadRef.current(file, { screen: doc.id, field: node.props.name, node })
    if (!out || !out.path) throw new Error('The upload did not answer with the stored file')
    return out
  }, [doc.id])

  // A table's rows: its binding to this screen's inputs (`{params.lines}`),
  // filled by whoever opened it — a workflow step's values.
  const rowsFor = useCallback((node) => {
    const rows = resolveBinding(node && node.props ? node.props.rows : undefined, params || {}, previous)
    return Array.isArray(rows) ? rows : []
  }, [params, previous])

  // Every row a choice can name — what a list shows a saved id as.
  const optionsFor = useCallback((node) => {
    if (node.props.data?.source === 'static') return { loading: false, items: node.props.data.options, error: null }
    return options[node.id] || { loading: false, items: [], error: null }
  }, [options])

  // What the person may choose NOW: a dependent dropdown's rows narrowed to
  // the value of the field it depends on, and, with nothing chosen there,
  // `waiting` — what to choose first.
  const choicesFor = useCallback((node) => {
    const all = optionsFor(node)
    const by = filterOf(node)
    if (!by) return all
    const items = narrowOptions(node, all.items, values)
    const above = values[by.field]
    if (above !== undefined && above !== null && above !== '') return { ...all, items }
    const parent = inputs.find((n) => n.props.name === by.field)
    return { ...all, items, waiting: `Choose ${(parent && parent.props.label) || by.field} first` }
  }, [optionsFor, values, inputs])

  // What the rules check a choice against — the narrowed rows, so a saved
  // sub type that does not belong to the type above is shown as wrong.
  const loadedItems = useMemo(() => {
    const map = {}
    const byId = new Map(optionNodes.map((n) => [n.id, n]))
    Object.entries(options).forEach(([id, o]) => {
      if (o.loading || o.error) return
      const n = byId.get(id)
      map[id] = n && filterOf(n) ? narrowOptions(n, o.items, values) : o.items
    })
    return map
  }, [options, optionNodes, values])
  live.current.loadedItems = loadedItems
  live.current.options = options

  const state = useMemo(() => (check.ok ? saveState(checkDoc, values, touched, loadedItems, controls) : { canSave: false, status: 'invalid', errors: {}, shown: {} }),
    [check.ok, checkDoc, values, touched, loadedItems, controls])

  // ── subforms: the handles they hand over, and which hold changes ──────
  const subApis = useRef({})          // node id → { validate, dirty, save, name }
  const subDirty = useRef(new Set())  // node ids of subforms with unsaved changes
  const [subVersion, setSubVersion] = useState(0)
  const registerSubform = useCallback((id, api) => {
    if (api) subApis.current[id] = api
    else { delete subApis.current[id]; subDirty.current.delete(id) }
  }, [])

  // ── saving ────────────────────────────────────────────────────────────
  const inFlight = useRef(null)     // the promise of the save running now

  /**
   * Is it fit to save? Says what is missing on every field — including the
   * ones nobody has been in yet — because pressing Save is the moment to.
   */
  const checkNow = useCallback(() => {
    const l = live.current
    const st = saveState(l.checkDoc, l.values, l.touched, l.loadedItems, l.controls)
    if (st.canSave) return { ok: true }
    const t = new Set([...l.touched, ...Object.keys(st.errors)])
    live.current.touched = t
    setTouched(t)
    setStatus('invalid')
    return { ok: false, errors: st.errors }
  }, [])

  /**
   * Save — what the Save button does. One AJAX call; never on its own.
   * `extra` is merged into what is sent: a subform's link, from its host.
   */
  const runSave = useCallback(async (extra) => {
    if (readOnlyRef.current) return { ok: false, readOnly: true }
    if (inFlight.current) return inFlight.current
    const l = live.current
    // A subform with changes is checked BEFORE anything is written, so a bad
    // bank account never leaves an employee saved without one.
    const subs = Object.entries(subApis.current).filter(([id]) => subDirty.current.has(id))
    const subsOk = subs.map(([, api]) => api.validate()).every(Boolean)
    const own = checkNow()
    if (!own.ok) return own
    if (!subsOk) { setStatus('invalid'); return { ok: false } }
    const customSave = hooksRef.current && typeof hooksRef.current.save === 'function'
    const writing = changes.current
    // Nothing to save to: no save given, or a screen with no table of its own
    // (a review screen in a workflow, whose values go only to the run).
    if ((!l.onSave || !l.source) && !customSave) { savedChanges.current = writing; setDirty(false); setStatus('saved'); return { ok: true } }

    setStatus('saving')
    setSaveError(null)
    const task = (async () => {
      try {
        const meta = { id: l.recordId, source: l.source, screen: l.doc.id, document: l.doc }
        const vals = extra ? { ...l.values, ...extra } : l.values
        const saved = await hook('save')(vals, {
          ...meta,
          isNew: l.recordId === null || l.recordId === undefined,
          // Save is where an app usually learns which branch it is on, so it
          // can switch steps off from here as well as from step().
          steps: live.current.steps,
          defaults: { save: (v) => (l.onSave ? l.onSave(v, meta) : undefined) }
        })
        // A new record's first save creates it; its id makes the next save an update.
        if (saved && typeof saved === 'object' && saved[l.recordKey] !== undefined && saved[l.recordKey] !== null) {
          setRecordId(saved[l.recordKey])
          live.current.recordId = saved[l.recordKey]
        }
        savedChanges.current = writing
        // A TAG FIELD'S CHIPS were handed to the screen's events, which kept
        // them as they keep them; the box is empty again for the next ones —
        // unless the person has gone on typing since Save was pressed.
        const tagNodes = inputNodes(l.doc, l.controls).filter(isTagField)
        if (tagNodes.length && changes.current === writing) {
          setValues((v) => {
            const next = { ...v }
            tagNodes.forEach((n) => { next[n.props.name] = [] })
            return next
          })
        }

        // THEN THE SUBFORMS, each with this record's id in its link field.
        // One that fails leaves this record saved and says which did not.
        if (subs.length) {
          const failed = []
          for (const [id, api] of subs) {
            const r = await api.save(live.current.recordId)
            if (!r || !r.ok) failed.push(`${api.name()}${r && r.error && r.error.message ? ` (${r.error.message})` : ''}`)
            // Read from the subform itself, now — its own report of being
            // clean arrives after this function has decided what to say.
            else if (!api.dirty()) subDirty.current.delete(id)
          }
          setSubVersion((v) => v + 1)
          if (failed.length) {
            setDirty(true)
            setSaveError(`this record was saved, but ${failed.join(', ')} was not`)
            setStatus('error')
            return { ok: false, record: saved }
          }
        }

        const still = changes.current !== writing || subDirty.current.size > 0
        setDirty(still)
        setSavedAt(new Date())
        setListVersion((v) => v + 1)
        setStatus(still ? 'pending' : 'saved')
        return { ok: true, record: saved }
      } catch (err) {
        const onFields = Array.isArray(err.fields) ? err.fields.filter((f) => f && f.field && f.message) : []
        if (onFields.length) {
          setServerErrors(Object.fromEntries(onFields.map((f) => [f.field, f.message])))
          setStatus('invalid')
          setSaveError(null)
        } else {
          setSaveError(err.message || 'Could not save')
          setStatus('error')
        }
        return { ok: false, error: err }
      } finally {
        inFlight.current = null
      }
    })()
    inFlight.current = task
    return task
  }, [setDirty, checkNow])

  /** A subform's changes are this form's unsaved changes too. */
  const subformDirty = useCallback((id, d) => {
    if (d) subDirty.current.add(id)
    else subDirty.current.delete(id)
    setDirty(changes.current !== savedChanges.current || subDirty.current.size > 0)
    if (d) setStatus('pending')
  }, [setDirty])

  const unsaved = () => changes.current !== savedChanges.current || subDirty.current.size > 0

  /** Save if there is anything unsaved — what a flow's Next does before moving on. */
  const flush = useCallback(async () => {
    if (inFlight.current) await inFlight.current
    if (unsaved()) return runSave()
    return { ok: true }
  }, [runSave])                                               // eslint-disable-line react-hooks/exhaustive-deps

  // EMBEDDED: hand the host what it needs to check and save this form as part
  // of its own Save. Read through refs, so the handle never goes stale.
  const onReadyRef = useRef(onReady); onReadyRef.current = onReady
  useEffect(() => {
    if (!onReadyRef.current) return undefined
    onReadyRef.current({
      validate: () => checkNow().ok,
      dirty: () => changes.current !== savedChanges.current,
      save: (ownerId) => runSave({ [link]: ownerId }),
      name: () => live.current.doc.name || live.current.doc.id
    })
    return () => { if (onReadyRef.current) onReadyRef.current(null) }
  }, [runSave, checkNow, link])

  /**
   * May the person leave? True when nothing is unsaved, or when they agree to
   * lose it. Cancel, the popup's × and opening another record all ask this.
   */
  const confirmDiscard = useCallback(() => {
    if (!unsaved()) return true
    // A phone app (React Native) has a window but no confirm: its design asks
    // itself, before it calls this, and here it is a yes.
    // eslint-disable-next-line no-alert
    return typeof window === 'undefined' || typeof window.confirm !== 'function' || window.confirm('Discard your unsaved changes?')
  }, [])

  // Closing the tab or reloading with unsaved changes: the browser's own prompt.
  useEffect(() => {
    if (!dirty || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined
    const warn = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  // ── editing ───────────────────────────────────────────────────────────
  const onChangeRef = useRef(onChange); onChangeRef.current = onChange
  const setValue = useCallback((node, raw) => {
    if (readOnlyRef.current) return
    let value = parseInput(node, raw)
    if ((node.type === 'dropdown' || node.type === 'radio') && value !== undefined) value = optionValue(optionsFor(node).items, value)
    if (node.type === 'multiselect' && Array.isArray(value)) value = value.map((v) => optionValue(optionsFor(node).items, v))
    const name = node.props.name
    let next = { ...live.current.values }
    if (value === undefined) delete next[name]
    else next[name] = value
    // A dropdown that depends on this one loses a choice it no longer offers.
    next = clearStale(inputs, next, name, (n) => { const o = live.current.options[n.id]; return o && !o.loading && !o.error ? o.items : null }, live.current.values)
    live.current.values = next
    setValues(next)
    setServerErrors((e) => {
      if (!(name in e)) return e
      const rest = { ...e }
      delete rest[name]
      return rest
    })
    if (!live.current.touched.has(name)) {
      const t = new Set(live.current.touched); t.add(name)
      live.current.touched = t
      setTouched(t)
    }
    onChangeRef.current?.(next)
    changes.current += 1
    setDirty(true)
    setStatus('pending')
  }, [optionsFor, inputs, setDirty])

  // AN AUTOCOMPLETE: what it suggests for what was typed, and what picking
  // one writes — the field, and the fields on this screen its `fill` names
  // (suggest.js). Each is set as if typed, so it is checked and saved alike.
  const suggestRef = useRef(suggest); suggestRef.current = suggest
  const suggestFor = useCallback((node) => {
    if (!suggestRef.current || !doc) return null
    return async (q) => {
      if (!shouldSuggest(node.props, q)) return []
      const place = 'suggest:' + node.id
      const signal = requests.start(place)
      try {
        return suggestionsOf(await suggestRef.current({ screen: doc.id, node: node.id, q: String(q).trim().slice(0, MAX_SUGGEST_QUERY), signal }))
      } finally {
        requests.finish(place, signal)
      }
    }
  }, [doc, requests])
  const pickSuggestion = useCallback((node, suggestion) => {
    const writes = pickValues(doc, node, suggestion)
    const byName = new Map(inputNodes(doc, controls).map((n) => [n.props.name, n]))
    Object.keys(writes).forEach((name) => { const n = byName.get(name); if (n) setValue(n, writes[name]) })
  }, [doc, controls, setValue])

  /** Leaving a field shows its message, even if nothing was typed. */
  const touch = useCallback((node) => {
    const name = node.props.name
    if (live.current.touched.has(name)) return
    const t = new Set(live.current.touched); t.add(name)
    live.current.touched = t
    setTouched(t)
  }, [])

  /** Open a record (null: a new one). Unsaved changes are dropped — ask confirmDiscard first. */
  const openRecord = useCallback(async (rec) => {
    if (inFlight.current) await inFlight.current
    changes.current = 0
    savedChanges.current = 0
    setDirty(false)
    const next = startValues(rec)
    live.current.values = next
    live.current.recordId = rec ? rec[recordKey] ?? null : null
    live.current.touched = new Set()
    setValues(next)
    setRecordId(live.current.recordId)
    setTouched(new Set())
    setSaveError(null)
    setServerErrors({})
    setStatus('idle')
    // Its subforms are this record's, so they are read again for it.
    setSubVersion((v) => v + 1)
  }, [startValues, recordKey, setDirty])

  const newRecord = useCallback(() => openRecord(null), [openRecord])

  // A different document, or a different record handed in, starts over.
  const firstRun = useRef(true)
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return }
    if (!check.ok) return
    openRecord(record || null)
  }, [doc, record]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── lists ─────────────────────────────────────────────────────────────
  const [lists, setLists] = useState({})   // node id → { loading, rows, error, counts }
  const fetchRecordsRef = useRef(fetchRecords); fetchRecordsRef.current = fetchRecords
  const fetchRowsRef = useRef(fetchRows); fetchRowsRef.current = fetchRows
  const fetchDownloadRef = useRef(fetchDownload); fetchDownloadRef.current = fetchDownload
  const saveFileRef = useRef(saveFile); saveFileRef.current = saveFile
  const listNodes = useMemo(() => (check.ok ? doc.nodes.filter((n) => n.type === 'list') : []), [doc, check.ok])
  // WHAT A FUNCTION-FED LIST IS NARROWED TO — the search typed and the chip
  // chosen. In the URL under the host's urlKey, so a refresh lands on the same
  // rows. The search waits for a pause in typing before it asks.
  const [listQ, setListQ] = useUrlListQuery(urlKey, 'q')
  const [listFilter, setListFilter] = useUrlListQuery(urlKey, 'filter')
  // A list's dropdown (props.pick) — the year, say: its options are the function's.
  const [listPick, setListPick] = useUrlListQuery(urlKey, 'pick')
  // A dashboard's KPI card (clicked: its rows) and date range (a preset, or
  // "from..to"), in the URL too. The range is turned into days when asked.
  const [listKpi, setListKpi] = useUrlListQuery(urlKey, 'kpi')
  const [listDates, setListDates] = useUrlListQuery(urlKey, 'dates')
  const rangeFor = useCallback((node) => {
    const r = node && node.props && node.props.dateRange
    if (!r) return null
    const offered = rangePresets(r).map((o) => o.value)
    return resolveRange(listDates || r.default || 'all', dayOf(new Date()), r.default || 'all', offered)
  }, [listDates])
  const [askedQ, setAskedQ] = useState(listQ)
  useEffect(() => {
    if (askedQ === listQ) return undefined
    const t = setTimeout(() => setAskedQ(listQ), SEARCH_PAUSE_MS)
    return () => clearTimeout(t)
  }, [listQ, askedQ])
  // A list whose text changes with time ("2h ago") asks again every so often.
  const refreshEvery = useMemo(() => Math.min(...listNodes.map((n) => n.props.refreshEvery || Infinity)), [listNodes])
  useEffect(() => {
    if (!Number.isFinite(refreshEvery)) return undefined
    const t = setInterval(() => setListVersion((v) => v + 1), refreshEvery * 1000)
    return () => clearInterval(t)
  }, [refreshEvery])
  useEffect(() => {
    if (!listNodes.length) return undefined
    let cancelled = false
    // A newer search, chip or record aborts these; so does leaving the screen.
    const asking = new AbortController()
    const signal = asking.signal
    listNodes.forEach((node) => {
      const src = listSource(doc, node)
      const fed = Boolean(node.props.rowsFrom)
      setLists((l) => ({ ...l, [node.id]: { rows: l[node.id]?.rows || [], counts: l[node.id]?.counts || {}, loading: true, error: null } }))
      const run = Promise.resolve().then(() => hook('get')({
        many: true, id: null, screen: doc.id, source: src, node, document: doc,
        steps: live.current.steps, signal,
        query: fed ? { q: askedQ, filter: listFilter, pick: listPick, kpi: listKpi, ...(rangeFor(node) || {}) } : undefined,
        defaults: {
          get: () => {
            // ROWS A FUNCTION WORKS OUT: the server runs the list's rowsFrom
            // with the search and the chip, and answers { rows, counts }.
            if (fed) {
              if (!fetchRowsRef.current) throw new Error(`No fetchRows was provided — the list's rows come from "${node.props.rowsFrom}"`)
              const range = rangeFor(node)
              const kpis = Array.isArray(node.props.kpis) ? node.props.kpis : []
              // On a screen about one record (it has a source, and a saved
              // record is open) the function is told which: this order's tasks.
              const about = doc.source && live.current.recordId !== null && live.current.recordId !== undefined ? live.current.recordId : undefined
              return fetchRowsRef.current({
                screen: doc.id, node: node.id, q: askedQ, filter: listFilter || undefined,
                pick: node.props.pick && listPick ? listPick : undefined,
                kpi: kpis.some((k) => k.key === listKpi) ? listKpi : undefined,
                from: range && range.from ? range.from : undefined,
                to: range && range.to ? range.to : undefined,
                id: about, signal
              })
            }
            if (!fetchRecordsRef.current) throw new Error(`No fetchRecords was provided to list "${src}"`)
            // A SUB-TABLE IS THIS RECORD'S. `belongsTo` names the column on
            // those rows that points back here, and the id is this record's
            // — which is nothing until it has been saved, and the server
            // answers with no rows rather than with everybody's.
            var link = node.props && node.props.belongsTo
            // A list of ANOTHER table is read through that table's own form
            // (its editScreen) — this screen's would read this screen's table.
            var through = node.props && node.props.source && node.props.source !== doc.source && node.props.editScreen ? node.props.editScreen : doc.id
            return fetchRecordsRef.current({
              source: src, screen: through, node,
              belongsTo: link || undefined,
              belongsToId: link ? live.current.recordId : undefined,
              signal
            })
          }
        }
      }))
      run
        .then((out) => {
          if (cancelled) return
          const rows = Array.isArray(out) ? out : out && Array.isArray(out.rows) ? out.rows : []
          const counts = out && !Array.isArray(out) && out.counts ? out.counts : {}
          const kpis = out && !Array.isArray(out) && out.kpis ? out.kpis : {}
          const pick = out && !Array.isArray(out) && out.pick ? out.pick : null
          setLists((l) => ({ ...l, [node.id]: { rows, counts, kpis, pick, loading: false, error: null } }))
        })
        .catch((err) => { if (!cancelled) setLists((l) => ({ ...l, [node.id]: { rows: l[node.id]?.rows || [], counts: l[node.id]?.counts || {}, loading: false, error: err.message || 'Could not load records' } })) })
    })
    return () => { cancelled = true; asking.abort() }
  }, [listNodes, listVersion, doc, askedQ, listFilter, listPick, listKpi, rangeFor, reloadKey, recordId]) // eslint-disable-line react-hooks/exhaustive-deps

  /** What a function-fed list is narrowed to, and how to change it. */
  const listQuery = useMemo(() => ({
    q: listQ, filter: listFilter, setQ: setListQ, setFilter: setListFilter,
    pick: listPick, setPick: setListPick,
    // Several dropdowns (props.pick as [{ key }]): one choice changed, the others kept.
    setPickOf: (key, value) => setListPick(withPick(listPick, key, value)),
    kpi: listKpi, setKpi: setListKpi,
    // The range a list shows (its own default until one is chosen), and choosing one.
    rangeFor, setDates: setListDates,
    // A list's Download (props.download): the file for what the list shows now — saved, or an Error thrown.
    canDownload: Boolean(fetchDownload),
    download: async (node) => {
      if (!fetchDownloadRef.current) throw new Error('No fetchDownload was provided')
      const out = await fetchDownloadRef.current(downloadQuery(doc, node, { q: askedQ, filter: listFilter, pick: listPick, kpi: listKpi, range: rangeFor(node) }))
      return saveDownload(downloadOf(out), saveFileRef.current)
    }
  }), [listQ, listFilter, setListQ, setListFilter, listPick, setListPick, listKpi, setListKpi, rangeFor, setListDates, fetchDownload, doc, askedQ])

  /** An activity cell's hover box: the column's function, for one row. */
  const fetchRowDetailsRef = useRef(fetchRowDetails); fetchRowDetailsRef.current = fetchRowDetails
  const rowDetails = useCallback((node, column, id) => {
    if (!fetchRowDetailsRef.current) return Promise.reject(new Error('No fetchRowDetails was provided'))
    const place = 'rowDetails:' + node.id
    const signal = requests.start(place)
    return Promise.resolve(fetchRowDetailsRef.current({ screen: doc.id, node: node.id, column: column.field, id, signal }))
      .finally(() => requests.finish(place, signal))
  }, [doc])

  const listFor = useCallback((node) => lists[node.id] || { rows: [], loading: false, error: null }, [lists])

  /** Extra row buttons from hooks.actions — each onClick gets the row's record. */
  const actionsFor = useCallback((node) => {
    const ctx = { screen: doc.id, source: listSource(doc, node), node, document: doc, refresh: () => setListVersion((v) => v + 1) }
    let extra
    try { extra = hook('actions')(ctx) } catch (err) { console.error('[factory] hooks.actions failed:', err); extra = [] }
    return (Array.isArray(extra) ? extra : []).filter((a) => a && a.label && typeof a.onClick === 'function').map((a) => ({
      ...a,
      onClick: (rec) => Promise.resolve().then(() => a.onClick(rec, ctx)).catch((err) => {
        console.error('[factory] action "' + a.label + '" failed:', err)
        // eslint-disable-next-line no-alert
        if (typeof window !== 'undefined' && typeof window.alert === 'function') window.alert(err.message || 'Could not ' + a.label)
      })
    }))
  }, [doc, lists])                                              // eslint-disable-line react-hooks/exhaustive-deps

  const onDeleteRef = useRef(onDelete); onDeleteRef.current = onDelete
  const deleteRecord = useCallback(async (node, rec) => {
    if (readOnlyRef.current) throw new Error('This screen is read-only')
    const id = rec ? rec[recordKey] : undefined
    await hook('delete')(rec, {
      id, source: listSource(doc, node), screen: doc.id, node, document: doc,
      defaults: {
        delete: (r) => {
          if (!onDeleteRef.current) throw new Error('No onDelete was provided')
          return onDeleteRef.current({ id: r ? r[recordKey] : id, source: listSource(doc, node), screen: doc.id, record: r })
        }
      }
    })
    // Deleting the record that is open leaves nothing to save into.
    if (id !== undefined && id === live.current.recordId) {
      await openRecord(null)
    }
    setListVersion((v) => v + 1)
  }, [doc, recordKey, openRecord])

  // ── popup: a list's Edit / New in its edit screen ─────────────────────
  const [popup, setPopup] = useState(null)   // { node, screenId, record, document, loading, error, label, place }
  const popupRef = useRef(popup); popupRef.current = popup
  // The RECORD open in it lives in the URL (`<urlKey>Open`): a refresh, Back,
  // or a link from a notification lands on it. A new record's form does not.
  const [openPlace, setOpenPlaceNow] = useUrlOpen(urlKey)
  // The setter changes with the URL; the popup's callbacks are made once.
  const setOpenPlaceRef = useRef(setOpenPlaceNow); setOpenPlaceRef.current = setOpenPlaceNow
  const setOpenPlace = useCallback((place) => setOpenPlaceRef.current(place), [])
  const screensRef = useRef(knownScreens); screensRef.current = knownScreens
  const fetchRecordRef = useRef(fetchRecord); fetchRecordRef.current = fetchRecord
  const loadScreenRef = useRef(loadScreen); loadScreenRef.current = loadScreen

  /**
   * Edit (a record) or New (null) in the list's edit screen — in a popup, or
   * on a page of the app's own when the list says so. A page is the app's to
   * open: the factory has no router, so it asks.
   */
  const openRecordRef = useRef(onOpenRecord); openRecordRef.current = onOpenRecord
  // `where`: a page opened at one part of the record — what a hover box's
  // entry points at ({ task: 'tk_3' }), handed to onOpenRecord as params.
  const openEditor = useCallback(async (node, rec, where) => {
    // New may open a form of its own (newScreen) while a row opens a view.
    const screenId = !rec && node.props.newScreen ? node.props.newScreen : node.props.editScreen

    // WHAT THE CHILD IS CALLED WITH. A sub-table's row belongs to THIS
    // record, so the link column is handed to the screen that adds one — the
    // same `params` a flow's Screen step passes. The person never sees it,
    // and never has to know which material they are adding a line to.
    const link = node.props.belongsTo
    const given = link && live.current.recordId ? { [link]: live.current.recordId } : null

    // A ROW THAT OPENS A PLACE: the address its function wrote in the row
    // (openLink) — the app goes there; the factory has no router.
    if (node.props.openLink && rec) {
      const address = rec[node.props.openLink]
      if (typeof address !== 'string' || !address) throw new Error('This row has no address in "' + node.props.openLink + '" to open')
      if (!openRecordRef.current) throw new Error('This list opens an address, but no onOpenRecord was provided to go there')
      return openRecordRef.current({ link: address, screen: null, id: rec[live.current.recordKey], record: rec, source: null, node, params: null })
    }

    if (node.props.openIn === 'page') {
      if (!openRecordRef.current) throw new Error('This list opens records on a page, but no onOpenRecord was provided to go there')
      const id = rec ? rec[live.current.recordKey] : null
      const at = where && typeof where === 'object' ? where : null
      return openRecordRef.current({ screen: screenId, id, record: rec || null, source: listSource(doc, node), node, params: given || at ? { ...(given || {}), ...(at || {}) } : given })
    }
    // Which row it is, in the popup's title: a function-fed row's first
    // column ("#GA1025"), so a screen of buttons says what it acts on.
    const head = node.props.rowsFrom && rec && Array.isArray(node.props.columns) ? node.props.columns[0] : null
    const label = head && rec[head.text || head.field] !== undefined && rec[head.text || head.field] !== null ? String(rec[head.text || head.field]) : null
    return openPopup({ node, screenId, rec, params: given, label })
  }, [])

  /**
   * Opens screen `screenId` in the popup: a record (`rec`, or just its `id`,
   * read again as it is now) or a new one called with `params`. A list's Edit / New open it
   * so, and so does a feed turning a comment into a task.
   */
  const openPopup = useCallback(async ({ node = null, screenId, rec = null, id, params: given = null, label = null, adding = null }) => {
    if (!rec && id !== undefined && id !== null && id !== '') rec = { [live.current.recordKey]: id }
    const placeId = rec ? rec[live.current.recordKey] : undefined
    const place = placeId !== undefined && placeId !== null && placeId !== ''
    if (place) setOpenPlace({ screen: screenId, id: placeId })
    // A list that reads its rows BESIDE it (openIn 'side'): the same popup,
    // drawn as a panel on the right by the design, the list still usable.
    const side = Boolean(node && node.type === 'list' && node.props && node.props.openIn === 'side')
    const base = { node, screenId, record: rec || null, document: null, loading: true, error: null, params: given, label, place, adding, side }
    setPopup(base)
    try {
      let found = screensRef.current && screensRef.current[screenId]
      if (!found && loadScreenRef.current) found = await loadScreenRef.current(screenId)
      if (!found) throw new Error(`Screen "${screenId}" was not provided — pass it in \`screens\` or supply loadScreen`)
      const checked = validateDocument(found, live.current.controls)
      if (!checked.ok) throw new Error(`Screen "${screenId}" is not valid: ${checked.errors[0].path} ${checked.errors[0].message}`)
      // Edit opens the record as it is NOW, through the server's get hooks —
      // not the list's copy, which may be stale or shaped for the list.
      let fresh = rec || null
      // A VIEW of the record — its details and comments, no fields and no
      // buttons — reads what it shows itself, by the id; there is nothing to
      // read through a form (and no form to read it through).
      const viewOnly = !inputNodes(found, live.current.controls).length && !found.nodes.some((n) => n.type === 'buttons')
      if (rec && rec[live.current.recordKey] !== undefined && !viewOnly) {
        const id = rec[live.current.recordKey]
        fresh = await hook('get')({
          many: false, id, screen: screenId, document: found,
          defaults: { get: () => (fetchRecordRef.current ? fetchRecordRef.current({ screen: screenId, id }) : rec) }
        })
      }
      setPopup((p) => (p && p.screenId === screenId ? { ...p, document: found, record: fresh, loading: false } : p))
    } catch (err) {
      // Gone since the list was drawn: say so, and read the list again so the row leaves it.
      const gone = isGone(err)
      setPopup((p) => (p && p.screenId === screenId ? { ...p, loading: false, error: gone ? GONE_TEXT : err.message } : p))
      if (gone) setListVersion((v) => v + 1)
    }
  }, [])

  // THE URL SAYS WHICH RECORD IS OPEN: opened from a link or a refresh, it
  // opens; gone from it (Back), the popup closes. Only a screen this document
  // itself opens records in is honoured — a link cannot make it open another.
  const openable = useMemo(() => (check.ok ? openableScreens(doc) : new Set()), [check.ok, doc])
  useEffect(() => {
    if (!openPlace) {
      if (popup && popup.place) setPopup(null)
      return
    }
    if (!openable.has(openPlace.screen)) return
    const shown = popup && popup.record ? popup.record[recordKey] : undefined
    if (popup && popup.screenId === openPlace.screen && String(shown) === openPlace.id) return
    // Called as a click would call it: a list's sub-table hands its link to
    // this record (so the form hides it), a feed's conversion its linkField.
    const owner = live.current.recordId
    const lists = doc.nodes.filter((n) => n.type === 'list' && (n.props.editScreen === openPlace.screen || n.props.newScreen === openPlace.screen))
    const feeds = doc.nodes.filter((n) => n.type === 'feed' && n.props.convert && n.props.convert.openScreen === openPlace.screen)
    const link = (lists.find((n) => n.props.belongsTo) || { props: {} }).props.belongsTo || (feeds[0] && feeds[0].props.convert.linkField)
    const given = link && owner !== null && owner !== undefined && owner !== '' ? { [link]: owner } : null
    openPopup({ node: lists[0] || null, screenId: openPlace.screen, id: openPlace.id, params: given })
  }, [openPlace, openable]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── subforms: the form each draws, and this record's row of it ────────
  //
  // Read when the screen opens, when another record is opened, and after a
  // Save — never just because the id changed, or a new record's first save
  // would re-read an empty row over the subform it is in the middle of saving.
  const [subforms, setSubforms] = useState({})   // node id → { loading, error, document, record }
  const subformNodes = useMemo(() => (check.ok ? doc.nodes.filter((n) => n.type === 'subform') : []), [doc, check.ok])
  useEffect(() => {
    if (!subformNodes.length) return undefined
    let cancelled = false
    subformNodes.forEach((node) => {
      const screenId = node.props.screen
      setSubforms((m) => ({ ...m, [node.id]: { ...(m[node.id] || {}), loading: true, error: null } }))
      ;(async () => {
        let found = screensRef.current && screensRef.current[screenId]
        if (!found && loadScreenRef.current) found = await loadScreenRef.current(screenId)
        if (!found) throw new Error(`Form "${screenId}" was not provided — pass it in \`screens\` or supply loadScreen`)
        const ownerId = live.current.recordId
        // Nothing to read for a record that is not saved yet: it owns nothing.
        if (ownerId === null || ownerId === undefined) return { document: found, record: null }
        const rows = await hook('get')({
          many: true, id: null, screen: screenId, source: found.source || null, node, document: found,
          defaults: {
            get: () => {
              if (!fetchRecordsRef.current) throw new Error(`No fetchRecords was provided to read "${screenId}"`)
              return fetchRecordsRef.current({
                source: found.source || null, screen: screenId, node,
                belongsTo: node.props.belongsTo, belongsToId: ownerId
              })
            }
          }
        })
        return { document: found, record: Array.isArray(rows) && rows.length ? rows[0] : null }
      })().then(
        (got) => { if (!cancelled) setSubforms((m) => ({ ...m, [node.id]: { loading: false, error: null, ...got } })) },
        (err) => { if (!cancelled) setSubforms((m) => ({ ...m, [node.id]: { ...(m[node.id] || {}), loading: false, error: err.message || 'Could not load the form' } })) }
      )
    })
    return () => { cancelled = true }
  }, [subformNodes, subVersion])                              // eslint-disable-line react-hooks/exhaustive-deps

  const subformFor = useCallback((node) => subforms[node.id] || { loading: true, error: null, document: null, record: null }, [subforms])

  /**
   * Add several (a list's bulkAdd): what its grid needs — the edit screen,
   * a table dropdown's options, a save per row (the host's onSave, as New's
   * popup saves, so the server's checks apply) and the list refreshed after.
   * A sub-table's link is filled in on every row, as New fills it.
   */
  const bulkFor = useCallback((node) => {
    const screenId = node.props.editScreen
    const link = node.props.belongsTo
    const params = link && live.current.recordId ? { [link]: live.current.recordId } : null
    return {
      params,
      loadScreen: async () => {
        let found = screensRef.current && screensRef.current[screenId]
        if (!found && loadScreenRef.current) found = await loadScreenRef.current(screenId)
        if (!found) throw new Error(`Screen "${screenId}" was not provided — pass it in \`screens\` or supply loadScreen`)
        return found
      },
      fetchOptions: async (table, field) => normaliseOptions(fetchOptionsRef.current ? await fetchOptionsRef.current({ table, node: field }) : []),
      save: async (vals) => {
        if (!onSaveRef.current) throw new Error('No onSave was provided')
        const found = (screensRef.current && screensRef.current[screenId]) || (loadScreenRef.current ? await loadScreenRef.current(screenId) : null)
        return onSaveRef.current(vals, { id: null, source: found ? found.source : listSource(doc, node), screen: screenId, document: found, isNew: true })
      },
      done: () => setListVersion((v) => v + 1)
    }
  }, [doc]) // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * The id of `node`'s row open beside it (openIn 'side'), or null — the row
   * the list marks as open. As a string: the URL's id and a row's compare.
   */
  const openRowFor = useCallback((node) => {
    const p = popup
    if (!p || !p.side || !p.node || !node || p.node.id !== node.id || !p.record) return null
    const id = p.record[recordKey]
    return id === undefined || id === null || id === '' ? null : String(id)
  }, [popup, recordKey])

  const closeEditor = useCallback(() => {
    setPopup(null)
    setOpenPlace(null)
    setListVersion((v) => v + 1)
  }, [])

  /** The popup's saves go to the host's onSave, and refresh the list behind it. */
  const onSaveRef = useRef(onSave); onSaveRef.current = onSave
  const popupSave = useCallback(async (vals, meta) => {
    const saved = onSaveRef.current ? await onSaveRef.current(vals, meta) : undefined
    // Opened by a box's "＋ New": the new one is picked in that box.
    const adding = popupRef.current && popupRef.current.adding
    if (adding && saved) {
      const id = saved[live.current.recordKey] !== undefined ? saved[live.current.recordKey] : saved.id
      if (id !== undefined && id !== null) madeNewRef.current(adding, { id, ...saved }, popupRef.current.screenId)
    }
    setListVersion((v) => v + 1)
    // The record behind it may have changed (a view's Edit saved): the host reads it again.
    if (buttonDoneRef.current) buttonDoneRef.current({ button: null, result: saved, record: null })
    return saved
  }, [])

  // ── "＋ New" in a choice (addNew.js) ──────────────────────────────────
  // A dropdown over a table, or an autocomplete, offers to add the thing it
  // needs without leaving this form: a screen opened in the popup for a new
  // record, or something the app draws there (`creators`, by name). Once
  // saved, the new one is picked — as if the person had chosen it.
  const [adding, setAdding] = useState(null)   // a creator open: { nodeId, item }
  // A way the app draws itself is offered only where the app gives it (a
  // phone app may not have the designer a web page has).
  const addNewFor = useCallback((node) => addNewItems(node && node.props, (id) => {
    const d = screensRef.current && screensRef.current[id]
    return d && d.name ? d.name : null
  }).filter((item) => !readOnlyRef.current && (!item.creator || Boolean(creators && creators[item.creator]))), [knownScreens, creators, readOnly]) // eslint-disable-line react-hooks/exhaustive-deps
  const startAdd = useCallback((node, item) => {
    if (!item) return
    // {values.x} in its params: x's value on this form now.
    const params = addParamsOf(item.params, live.current.values)
    if (item.screen) return openPopup({ node, screenId: item.screen, params, adding: node.id })
    setAdding({ nodeId: node.id, item: { ...item, params } })
  }, [openPopup])
  /** What was made, put in its box: a dropdown's id (its options read again), an autocomplete's suggestion. */
  const madeNew = useCallback(async (nodeId, made, screenId) => {
    const node = inputs.find((n) => n.id === nodeId)
    if (!node) return
    // The "＋ New" entry that opened that screen: its `value` names the option.
    const item = screenId ? addNewItems(node.props).find((i) => i.screen === screenId) : null
    const v = madeValue(node, made, item)
    if (!v) return
    if (node.type === 'dropdown') {
      setOptionsVersion((x) => x + 1)
      setValue(node, v.id)
      return
    }
    // An autocomplete: what it would have suggested for it, so the fields
    // that suggestion fills (an id beside the name) are filled too.
    let hit = null
    if (suggestRef.current) {
      const place = 'suggest:' + node.id
      const signal = requests.start(place)
      try { hit = suggestionFor(v, suggestionsOf(await suggestRef.current({ screen: doc.id, node: node.id, q: String(v.label || v.value).slice(0, MAX_SUGGEST_QUERY), signal }))) } catch (e) { hit = null } finally { requests.finish(place, signal) }
    }
    if (hit) pickSuggestion(node, hit)
    else setValue(node, v.value)
  }, [inputs, setValue, pickSuggestion, doc, requests])
  const madeNewRef = useRef(madeNew); madeNewRef.current = madeNew
  const addingNow = adding ? { ...adding, node: inputs.find((n) => n.id === adding.nodeId) || null } : null
  const finishAdd = useCallback((made) => {
    const open = adding
    setAdding(null)
    if (open) madeNew(open.nodeId, made)
  }, [adding, madeNew])
  const cancelAdd = useCallback(() => setAdding(null), [])

  // ── buttons ───────────────────────────────────────────────────────────
  // A button acts on the record this screen is about: the one the host
  // handed in, with whatever the form has changed on top. Whether each shows
  // and is greyed out is read from it; the press runs on the server, which
  // checks the same again on the saved record.
  const pressRef = useRef(pressButton); pressRef.current = pressButton
  const buttonUploadRef = useRef(uploadButtonFile); buttonUploadRef.current = uploadButtonFile
  const buttonOptionsRef = useRef(buttonOptions); buttonOptionsRef.current = buttonOptions
  const buttonDoneRef = useRef(onButtonDone); buttonDoneRef.current = onButtonDone

  /** A button pressed in the popup: the list behind it shows the change. */
  const popupPressed = useCallback((result) => {
    setListVersion((v) => v + 1)
    if (buttonDoneRef.current) buttonDoneRef.current(result)
    // The record in the popup is read again: what the press changed (a status)
    // decides which of its buttons show now.
    const p = popupRef.current
    const id = p && p.record ? p.record[live.current.recordKey] : undefined
    if (!p || !p.document || id === undefined || id === null || !fetchRecordRef.current) return
    const screenId = p.screenId
    Promise.resolve(fetchRecordRef.current({ screen: screenId, id }))
      .then((fresh) => { if (fresh) setPopup((q) => (q && q.screenId === screenId && q.record && q.record[live.current.recordKey] === id ? { ...q, record: fresh } : q)) })
      // The press removed the record (Delete): nothing left to show — the popup closes.
      .catch((err) => { if (isGone(err)) { setPopup((q) => (q && q.screenId === screenId ? null : q)); setOpenPlace(null) } })
  }, [])
  const [pressing, setPressing] = useState(null)        // button id on the wire
  const [buttonNote, setButtonNote] = useState(null)    // { kind: 'done' | 'error', text, button }
  // A record's comments and history (feed controls) — useFeeds.js.
  // A comment turned into a task opens the task's form in the popup, and the
  // feed asks again once that popup saves (listVersion), so the comment shows
  // the task it became.
  const { feedFor } = useFeeds({ doc, recordId, fetchFeed, onSave, uploadFile, loadScreen, reloadKey: `${reloadKey ?? ''}:${listVersion}`, openPopup })
  // What is known about the record (details panels) — useRecordDetails.js.
  const { detailsFor } = useRecordDetails({ doc, recordId, fetchDetails, reloadKey: `${reloadKey ?? ''}:${listVersion}` })

  const buttonRecord = useMemo(() => ({ ...(record || {}), ...values, [recordKey]: recordId }), [record, values, recordKey, recordId])
  // A panel of buttons on ONE record: this screen's (a buttons control), or a
  // row's (a list's run entries in its "…" menu — the row's id is the record).
  // `entry`: a feed entry the buttons are on (a feed's entryButtons) — its id goes with the press.
  const panelFor = useCallback((list, rec, id, entry) => ({
    record: rec,
    buttons: (list || [])
      .filter((b) => buttonShown(b, rec))
      .map((b) => ({ ...b, pressed: buttonPressed(b, rec), disabled: buttonDisabled(b, rec) || id === null || id === undefined })),
    pressing,
    note: buttonNote,
    clearNote: () => setButtonNote(null),
    readFile: readFile || null,
    // What a checklist in the button's popup offers, for this record — asked on the server.
    options: buttonOptions ? (b, field) => {
      const place = 'buttonOptions:' + b.id + ':' + field
      const signal = requests.start(place)
      return Promise.resolve(buttonOptionsRef.current({ screen: doc.id, button: b.id, id, field, signal }))
        .finally(() => requests.finish(place, signal))
    } : null,
    // A file the button's ask.file takes: stored first, its path sent with the press.
    upload: async (file, b) => {
      if (!buttonUploadRef.current) throw new Error('No uploadButtonFile was provided, so this button cannot take a file')
      const out = await buttonUploadRef.current(file, { screen: doc.id, button: b.id })
      if (!out || !out.path) throw new Error('The upload did not answer with the stored file')
      return out
    },
    press: async (b, typed, files, values) => {
      // A button that OPENS a screen on this record (Edit → its form): the popup, as a list's Edit opens it.
      if (b.opens) { setButtonNote(null); openPopup({ screenId: b.opens, id, label: b.label }); return true }
      if (!pressRef.current) { setButtonNote({ kind: 'error', text: 'No pressButton was provided', button: b.id }); return false }
      setPressing(b.id)
      setButtonNote(null)
      try {
        const result = await pressRef.current({ screen: doc.id, button: b.id, id, note: typed, files, values, ...(entry ? { entry: entry.id } : {}) })
        setButtonNote({ kind: 'done', text: (result && result.message) || `${b.label} — done`, button: b.id })
        setListVersion((v) => v + 1)
        if (buttonDoneRef.current) buttonDoneRef.current({ button: b, result, record: rec })
        return true
      } catch (err) {
        const gone = isGone(err)
        setButtonNote({ kind: 'error', text: gone ? GONE_TEXT : (err.message || `Could not ${b.label}`), button: b.id })
        if (gone) setListVersion((v) => v + 1)
        return false
      } finally {
        setPressing(null)
      }
    }
  }), [pressing, buttonNote, doc, readFile, buttonOptions, openPopup])
  const buttonsFor = useCallback((node) => panelFor((node.props && node.props.buttons) || [], buttonRecord, recordId), [panelFor, buttonRecord, recordId])
  /** A row's "…" buttons (a list's rowMenu run entries), pressed on that row's record. */
  const rowButtonsFor = useCallback((node, row) => panelFor(rowMenuButtons(node), row || {}, row ? row[recordKey] : undefined), [panelFor, recordKey])
  /** A feed entry's buttons (the feed's entryButtons it offers), pressed on the screen's record with the entry named. */
  const entryButtonsFor = useCallback((node, entry) => panelFor(entryButtonsOf(node, entry), buttonRecord, recordId, entry), [panelFor, buttonRecord, recordId])
  /** A details panel's row buttons (rowButtons), pressed on the screen's record with the values a row gives them. */
  const detailsButtonsFor = useCallback((node) => panelFor((node && node.props && Array.isArray(node.props.rowButtons) && node.props.rowButtons) || [], buttonRecord, recordId), [panelFor, buttonRecord, recordId])

  // MENU TILES (tiles.js): the app's menu, handed in, without the keys the
  // control leaves out; a tile pressed is the app's to go to.
  const navigateRef = useRef(onNavigate); navigateRef.current = onNavigate
  const tilesFor = useCallback((node) => ({
    items: tilesOf(menu, node && node.props && node.props.exclude),
    open: navigateRef.current ? (item) => navigateRef.current(item) : null
  }), [menu])

  // A RECORDER (recorder.js): the session and where its video goes are the
  // app's, handed in as they are.
  // A recorder whose document names uploadFrom gets the host's uploadLink for
  // this screen and node (createFactoryApi asks @xeplr/factory to run the
  // function), unless the host's recording already brings its own.
  const recorderFor = useCallback((node) => {
    if (!recording) return null
    const from = node && node.props && node.props.uploadFrom
    if (!from || typeof recording.uploadLink === 'function' || typeof uploadLink !== 'function' || !doc) return recording
    return { ...recording, uploadLink: (o) => uploadLink({ ...(o || {}), screen: doc.id, node: node.id }) }
  }, [recording, uploadLink, doc])

  return {
    document: doc,
    tilesFor,
    recorderFor,
    documentErrors: linkError ? [...check.errors, linkError] : check.errors,
    embedded,
    subformFor,
    registerSubform,
    subformDirty,
    popup,
    fieldsFor,
    openEditor,
    closeEditor,
    bulkFor,
    popupSave,
    popupPressed,
    openRowFor,
    addNewFor,
    startAdd,
    adding: addingNow,
    finishAdd,
    cancelAdd,
    values,
    recordId,
    errors: { ...state.shown, ...serverErrors },
    allErrors: state.errors,
    status,
    saveError,
    savedAt,
    setValue,
    touch,
    suggestFor,
    pickSuggestion,
    optionsFor,
    choicesFor,
    rowsFor,
    done: onDone || null,
    steps: stepControl,
    visibleNodes,
    folds,
    upload,
    fileUrl,
    readFile: readFile || null,
    flush,
    save: runSave,
    saveNow: runSave,
    dirty,
    confirmDiscard,
    openRecord,
    newRecord,
    listFor,
    listQuery,
    rowDetails,
    buttonsFor,
    rowButtonsFor,
    feedFor,
    entryButtonsFor,
    detailsButtonsFor,
    detailsFor,
    deleteRecord,
    recordKey,
    canDelete: !readOnly && (Boolean(onDelete) || Boolean(hooks && typeof hooks.delete === 'function')),
    readOnly: Boolean(readOnly),
    actionsFor,
    hooks
  }
}

/** Rows from the host → [{ id, name }]. Anything else on a row is ignored. */
export function normaliseOptions(rows, column) {
  return (Array.isArray(rows) ? rows : [])
    .filter((r) => r && r.id !== undefined && r.id !== null)
    .map((r) => {
      const o = { id: r.id, name: r.name == null ? String(r.id) : String(r.name) }
      // The column a dependent dropdown narrows by — only when the server sent it.
      if (column && Object.prototype.hasOwnProperty.call(r, column)) o[column] = r[column]
      return o
    })
}
