import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  EMAIL_BLOCKS, EMAIL_SETTINGS, createEmail, findBlock, addBlock as addTo, setBlockProps, setColumnCount, moveBlock as moveIn,
  removeBlock, copyBlock, setEmailProperty, validateEmail, emailErrorsByBlock, emailHtml, emailBlockGroups
} from './email.js'
import { getAtPath } from './propertyPath.js'
import { useUrlSelection, useUrlTab } from './useUrlPlaces.js'

// The email designer's controller: the email being made, which block is
// selected, and every change the designer can make. No JSX —
// designs/EmailBuilderSample.jsx draws it; a host with its own design uses
// this hook directly.
//
// STORAGE IS THE HOST'S, as in useFactoryBuilder: it starts from the
// `document` handed in and gives the result to `onSave`. NOTHING SAVES
// ITSELF — Save is an act, offered when there is something to save, and only
// a valid email is saved.

/**
 * @param document    the email to edit; omitted → a new empty one
 * @param name        a new email's name (when no document)
 * @param onSave      async (document) → void, from Save; only a valid email
 * @param onChange    (document) → void, every edit
 * @param onSendTest  async (document, { subject, html, text }) → void; omitted → no "Send me a test"
 * @param values      [{ name, label? }] — the {{values}} the host fills at send time, offered as you type {{
 * @param blocks      the block registry (default: the built-ins; withBlocks adds a host's)
 * @param urlKey      where the selected block and Desktop/Phone live in the URL
 *                    (`<urlKey>Selected`, `<urlKey>Tab`). Omitted → kept in memory.
 */
export function useEmailBuilder({ document: given, name, onSave, onChange, onSendTest, values = [], blocks = EMAIL_BLOCKS, urlKey } = {}) {
  const [doc, setDoc] = useState(() => given || createEmail({ id: 'email', name: name || 'New email' }))
  const docRef = useRef(doc); docRef.current = doc
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(null)
  const [savedAt, setSavedAt] = useState(null)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState(null)

  // A different email handed in replaces the draft; the same one as a fresh
  // object (a host re-reading what it saved) does not.
  const lastGiven = useRef(given)
  useEffect(() => {
    if (!given || given === lastGiven.current) return
    lastGiven.current = given
    if (JSON.stringify(given) === JSON.stringify(docRef.current)) return
    docRef.current = given
    setDoc(given)
    setDirty(false)
  }, [given])

  const onChangeRef = useRef(onChange); onChangeRef.current = onChange
  const update = useCallback((fn) => {
    const current = docRef.current
    const next = fn(current)
    if (next === current) return current
    docRef.current = next
    setDoc(next)
    setDirty(true)
    setTestResult(null)
    onChangeRef.current?.(next)
    return next
  }, [])

  // ── selection: one block, named in the URL ─────────────────────────────
  const [selectedId, select] = useUrlSelection(urlKey)
  const selected = selectedId === null ? null : findBlock(doc, selectedId)
  const selectedBlock = selected ? selected.block : null
  const [view, setView] = useUrlTab(urlKey, 'desktop')

  // ── edits ──────────────────────────────────────────────────────────────
  /**
   * Add a block and select it. Next to the selected block (inside its column
   * when it is in one), or into a given column, or at the end. Columns never
   * go into a column: they land after the columns block instead.
   */
  const addBlock = useCallback((type, where) => {
    let added = null
    update((d) => {
      let at = where
      if (!at) {
        const sel = selectedId === null ? null : findBlock(d, selectedId)
        const def = blocks[type]
        if (sel) at = def && def.container && sel.parentId ? { after: sel.parentId } : { after: sel.block.id }
      }
      const r = addTo(d, type, at || {}, blocks)
      added = r.id
      return r.doc
    })
    if (added) select(added)
    return added
  }, [update, blocks, selectedId, select])

  const setProperty = useCallback((id, path, value) => update((d) => {
    if (path === 'props.count') return setColumnCount(d, id, Number(value))
    const key = path.replace(/^props\./, '')
    return setBlockProps(d, id, { [key]: value })
  }), [update])

  const setEmail = useCallback((path, value) => update((d) => setEmailProperty(d, path, value === '' ? undefined : value)), [update])
  const moveBlock = useCallback((id, delta) => update((d) => moveIn(d, id, delta)), [update])
  const remove = useCallback((id) => {
    update((d) => removeBlock(d, id))
    if (id === selectedId) select(null)
  }, [update, selectedId, select])
  const copy = useCallback((id) => {
    let made = null
    update((d) => { const r = copyBlock(d, id); made = r.id; return r.doc })
    if (made) select(made)
  }, [update, select])

  /** A property's value, for the panel: `props.count` is how many columns there are. */
  const valueOf = useCallback((block, path) => {
    if (path === 'props.count') return ((block.props && block.props.columns) || []).length
    return getAtPath(block, path)
  }, [])

  // ── checks, preview ────────────────────────────────────────────────────
  const validation = useMemo(() => validateEmail(doc, blocks), [doc, blocks])
  const errorsByBlock = useMemo(() => emailErrorsByBlock(doc, validation.errors), [doc, validation])
  const preview = useMemo(() => emailHtml(doc, { blocks, draft: true }), [doc, blocks])
  const groups = useMemo(() => emailBlockGroups(blocks), [blocks])

  // ── save ───────────────────────────────────────────────────────────────
  const onSaveRef = useRef(onSave); onSaveRef.current = onSave
  const savingRef = useRef(false)
  const save = useCallback(async () => {
    const current = docRef.current
    const check = validateEmail(current, blocks)
    if (!check.ok) return { ok: false, errors: check.errors }
    if (!onSaveRef.current) return { ok: false, errors: [{ path: '', message: 'No onSave was provided' }] }
    if (savingRef.current) return { ok: false, busy: true }
    savingRef.current = true
    setSaving(true)
    setSaveError(null)
    try {
      await onSaveRef.current(current)
      if (docRef.current === current) setDirty(false)
      setSavedAt(new Date())
      return { ok: true }
    } catch (err) {
      setSaveError(err.message || 'Could not save')
      return { ok: false, errors: [{ path: '', message: err.message }] }
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }, [blocks])

  // ── a test to the person designing it ──────────────────────────────────
  const onSendTestRef = useRef(onSendTest); onSendTestRef.current = onSendTest
  const sendTest = useCallback(async () => {
    const current = docRef.current
    if (!onSendTestRef.current || !validateEmail(current, blocks).ok) return
    setTesting(true)
    setTestResult(null)
    try {
      await onSendTestRef.current(current, emailHtml(current, { blocks }))
      setTestResult({ ok: true, message: 'Test sent' })
    } catch (err) {
      setTestResult({ ok: false, message: err.message || 'Could not send the test' })
    } finally {
      setTesting(false)
    }
  }, [blocks])

  // The same words useFactoryBuilder uses, so both designers say the same.
  const status = saving ? 'saving'
    : saveError ? 'error'
    : dirty && !validation.ok ? 'invalid'
    : dirty ? 'unsaved'
    : savedAt ? 'saved'
    : 'idle'

  return {
    document: doc, blocks, groups, settings: EMAIL_SETTINGS, values,
    selected, selectedBlock, selectedDef: selectedBlock ? blocks[selectedBlock.type] || null : null, select,
    view, setView,
    addBlock, setProperty, setEmail, moveBlock, remove, copy, valueOf,
    validation, errorsByBlock, preview,
    dirty, saving, saveError, savedAt, status, save,
    canSendTest: Boolean(onSendTest), sendTest, testing, testResult
  }
}
