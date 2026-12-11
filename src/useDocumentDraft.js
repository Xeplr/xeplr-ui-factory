import { useCallback, useEffect, useRef, useState } from 'react'

// A document being designed — an email, a Slack message — held as a draft:
// every edit, whether there is something to save, and Save. The block
// designers' shared part (useEmailBuilder, useSlackBuilder); no JSX.
//
// STORAGE IS THE HOST'S: it starts from the `given` document and hands the
// result to `onSave`. NOTHING SAVES ITSELF — Save is an act, and only a
// document `validate` accepts is saved.

/**
 * @param given     the document to edit; omitted → `create()`
 * @param create    () → a new document
 * @param validate  (doc) → { ok, errors }
 * @param onSave    async (doc) → void
 * @param onChange  (doc) → void, every edit
 * @param onEdit    () → void, every edit (a designer clears what an edit makes stale)
 */
export function useDocumentDraft({ given, create, validate, onSave, onChange, onEdit }) {
  const [doc, setDoc] = useState(() => given || create())
  const docRef = useRef(doc); docRef.current = doc
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(null)
  const [savedAt, setSavedAt] = useState(null)

  // A different document handed in replaces the draft; the same one as a
  // fresh object (a host re-reading what it saved) does not.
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
  const onEditRef = useRef(onEdit); onEditRef.current = onEdit
  const update = useCallback((fn) => {
    const current = docRef.current
    const next = fn(current)
    if (next === current) return current
    docRef.current = next
    setDoc(next)
    setDirty(true)
    onEditRef.current?.()
    onChangeRef.current?.(next)
    return next
  }, [])

  const validateRef = useRef(validate); validateRef.current = validate
  const onSaveRef = useRef(onSave); onSaveRef.current = onSave
  const savingRef = useRef(false)
  const save = useCallback(async () => {
    const current = docRef.current
    const check = validateRef.current(current)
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
  }, [])

  /** The same words useFactoryBuilder uses, so every designer says the same. */
  const statusOf = (valid) => (saving ? 'saving'
    : saveError ? 'error'
    : dirty && !valid ? 'invalid'
    : dirty ? 'unsaved'
    : savedAt ? 'saved'
    : 'idle')

  return { doc, docRef, update, dirty, saving, saveError, savedAt, save, statusOf }
}
