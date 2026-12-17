import { useCallback, useMemo, useRef } from 'react'
import {
  EMAIL_BLOCKS, EMAIL_SETTINGS, createEmail, findBlock, addBlock as addTo, setBlockProps, setColumnCount, moveBlock as moveIn,
  removeBlock, copyBlock, setEmailProperty, validateEmail, emailErrorsByBlock, emailHtml, emailBlockGroups, fillEmail, sampleValues
} from './email.js'
import { samplePaths } from './slack.js'
import { getAtPath } from './propertyPath.js'
import { useUrlSelection, useUrlTab } from './useUrlPlaces.js'
import { useDocumentDraft } from './useDocumentDraft.js'
import { useDesignSample, useDesignTest } from './useDesignParts.js'

// The email designer's controller: the email being made, which block is
// selected, and every change the designer can make. No JSX —
// designs/EmailBuilderSample.jsx draws it; a host with its own design uses
// this hook directly.
//
// STORAGE IS THE HOST'S, as in useFactoryBuilder: the draft, Save and its
// status are useDocumentDraft's; the sample and "Send a test" are
// useDesignParts' — the same parts as the Slack and text designers, so a
// host learns one designer. Only a valid email is saved; nothing saves itself.
//
// THE SAMPLE: made-up values ({ firstName: 'Asha' }) kept on the email. The
// preview and the test are filled with them (sampleValues: a value the
// sample lacks stays showing as {{name}}); without one they show {{values}}.

/**
 * @param document    the email to edit; omitted → a new empty one
 * @param name        a new email's name (when no document)
 * @param onSave      async (document) → void, from Save; only a valid email
 * @param onChange    (document) → void, every edit
 * @param onSendTest  async (document, { subject, preheader, html, text }, target) → void; omitted → no
 *                    "Send a test". The message is filled with the sample.
 * @param testTargets [{ id, label }] — where a test may go; omitted → the host decides (usually the
 *                    person designing), and no choice is shown
 * @param samples     [{ id, label, payload }] — real values to design against, offered in one click
 * @param values      [{ name, label?, list? }] — the {{values}} the host fills at send time, offered as
 *                    you type {{ (the sample's own are offered too)
 * @param blocks      the block registry (default: the built-ins; withBlocks adds a host's)
 * @param urlKey      where the selected block and Desktop/Phone live in the URL
 *                    (`<urlKey>Selected`, `<urlKey>Tab`). Omitted → kept in memory.
 */
export function useEmailBuilder({ document: given, name, onSave, onChange, onSendTest, testTargets = null, samples = [], values = [], blocks = EMAIL_BLOCKS, urlKey } = {}) {
  const clearTest = useRef(null)
  const validate = useCallback((d) => validateEmail(d, blocks), [blocks])
  const { doc, docRef, update, dirty, saving, saveError, savedAt, save, statusOf } = useDocumentDraft({
    given,
    create: () => createEmail({ id: 'email', name: name || 'New email' }),
    validate,
    onSave,
    onChange,
    onEdit: () => clearTest.current?.()
  })
  const test = useDesignTest({
    docRef,
    isValid: (d) => validateEmail(d, blocks).ok,
    fill: (d) => fillEmail(emailHtml(d, { blocks }), sampleValues(d, d.sample)),
    onSendTest,
    testTargets
  })
  clearTest.current = test.clearTestResult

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
  const sample = useDesignSample({ given, initial: doc.sample, samples, setSample: (v) => update((d) => setEmailProperty(d, 'sample', v)) })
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
  /** The draft, filled with the sample when there is one. A sample value that cannot go in an email is said, not drawn. */
  const preview = useMemo(() => {
    const drawn = emailHtml(doc, { blocks, draft: true })
    if (doc.sample === undefined) return drawn
    try { return fillEmail(drawn, sampleValues(doc, doc.sample)) } catch (err) { return { ...drawn, sampleProblem: err.message } }
  }, [doc, blocks])
  const groups = useMemo(() => emailBlockGroups(blocks), [blocks])
  /** The host's values, then the sample's (its lists marked, for a table of rows). */
  const offered = useMemo(() => {
    const out = [...values]
    samplePaths(doc.sample).filter((p) => !p.of).forEach((p) => {
      if (!out.some((v) => v.name === p.path)) out.push({ name: p.path, label: p.value, ...(p.list ? { list: true } : {}) })
    })
    return out
  }, [values, doc.sample])

  return {
    document: doc, blocks, groups, settings: EMAIL_SETTINGS, values: offered,
    selected, selectedBlock, selectedDef: selectedBlock ? blocks[selectedBlock.type] || null : null, select,
    view, setView,
    addBlock, setProperty, setEmail, setMessage: setEmail, moveBlock, remove, copy, valueOf,
    sampleText: sample.sampleText, sampleError: sample.sampleError, setSampleText: sample.setSampleText, samples: sample.samples, useSample: sample.useSample,
    validation, errorsByBlock, preview,
    dirty, saving, saveError, savedAt, status: statusOf(validation.ok), save,
    canSendTest: test.canSendTest, sendTest: test.sendTest, testing: test.testing, testResult: test.testResult,
    testTargets: test.testTargets, testTarget: test.testTarget, setTestTarget: test.setTestTarget
  }
}
