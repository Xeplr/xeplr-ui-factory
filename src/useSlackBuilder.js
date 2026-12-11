import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  SLACK_BLOCKS, SLACK_SETTINGS, MAX_SAMPLE_BYTES, createSlack, addSlackBlock, setSlackBlockProps, moveSlackBlock, removeSlackBlock,
  copySlackBlock, findSlackBlock, setSlackProperty, validateSlack, slackErrorsByBlock, fillSlack, slackBlockGroups, samplePaths
} from './slack.js'
import { getAtPath } from './propertyPath.js'
import { useUrlSelection } from './useUrlPlaces.js'
import { useDocumentDraft } from './useDocumentDraft.js'

// The Slack message designer's controller: the message being made, the
// sample it is designed against, which block is selected, every change, and
// the preview — the message Slack would be sent for the sample. No JSX:
// designs/SlackBuilderSample.jsx draws it; a host with its own design uses
// this hook directly. The draft and Save are useDocumentDraft's.

/**
 * @param document   the message to edit; omitted → a new empty one
 * @param name       a new message's name (when no document)
 * @param onSave     async (document) → void, from Save; only a valid message
 * @param onChange   (document) → void, every edit
 * @param onSendTest async (document, message, target) → void; omitted → no "Send a test"
 * @param testTargets [{ id, label }] — where a test may go (the channels the
 *                   host's bots see); the one chosen is `target`. Omitted →
 *                   the host decides, and no choice is shown
 * @param samples    [{ id, label, payload }] — what senders really posted (a
 *                   notification's calls), offered as the sample in one click
 * @param blocks     the block registry
 * @param urlKey     where the selected block lives in the URL (`<urlKey>Selected`)
 */
export function useSlackBuilder({ document: given, name, onSave, onChange, onSendTest, testTargets = null, samples = [], blocks = SLACK_BLOCKS, urlKey } = {}) {
  const [testing, setTesting] = useState(false)
  const [chosenTarget, setTestTarget] = useState(null)
  // The target chosen, while it is still offered; else the first offered.
  const targets = Array.isArray(testTargets) ? testTargets : null
  const testTarget = targets ? (targets.find((t) => t.id === chosenTarget) || targets[0] || null) : null
  const [testResult, setTestResult] = useState(null)
  const validate = useCallback((d) => validateSlack(d, blocks), [blocks])
  const { doc, docRef, update, dirty, saving, saveError, savedAt, save, statusOf } = useDocumentDraft({
    given,
    create: () => createSlack({ id: 'message', name: name || 'New Slack message' }),
    validate,
    onSave,
    onChange,
    onEdit: () => setTestResult(null)
  })

  // ── selection ──────────────────────────────────────────────────────────
  const [selectedId, select] = useUrlSelection(urlKey)
  const selected = selectedId === null ? null : findSlackBlock(doc, selectedId)
  const selectedBlock = selected ? selected.block : null

  // ── edits ──────────────────────────────────────────────────────────────
  /** Add a block after the selected one (or at the end) and select it. */
  const addBlock = useCallback((type) => {
    let added = null
    update((d) => {
      const sel = selectedId === null ? null : findSlackBlock(d, selectedId)
      const r = addSlackBlock(d, type, sel ? { after: sel.block.id } : {}, blocks)
      added = r.id
      return r.doc
    })
    if (added) select(added)
    return added
  }, [update, blocks, selectedId, select])

  const setProperty = useCallback((id, path, value) => update((d) => setSlackBlockProps(d, id, { [path.replace(/^props\./, '')]: value })), [update])
  const setMessage = useCallback((path, value) => update((d) => setSlackProperty(d, path, value)), [update])
  const moveBlock = useCallback((id, delta) => update((d) => moveSlackBlock(d, id, delta)), [update])
  const remove = useCallback((id) => {
    update((d) => removeSlackBlock(d, id))
    if (id === selectedId) select(null)
  }, [update, selectedId, select])
  const copy = useCallback((id) => {
    let made = null
    update((d) => { const r = copySlackBlock(d, id); made = r.id; return r.doc })
    if (made) select(made)
  }, [update, select])
  const valueOf = useCallback((block, path) => getAtPath(block, path), [])

  // ── the sample: what a sender posts, typed or pasted as JSON ──────────
  // The words typed are kept as typed until they read as JSON; only then do
  // they become the message's sample (so a half-pasted sample never clears it).
  const [sampleText, setSampleTextState] = useState(() => (doc.sample === undefined ? '' : JSON.stringify(doc.sample, null, 2)))
  const [sampleError, setSampleError] = useState(null)
  // A different message handed in shows its own sample.
  useEffect(() => {
    if (!given) return
    setSampleTextState(given.sample === undefined ? '' : JSON.stringify(given.sample, null, 2))
    setSampleError(null)
  }, [given])
  const setSampleText = useCallback((text) => {
    setSampleTextState(text)
    if (!String(text).trim()) { setSampleError(null); update((d) => setSlackProperty(d, 'sample', undefined)); return }
    if (String(text).length > MAX_SAMPLE_BYTES) { setSampleError(`A sample must be under ${MAX_SAMPLE_BYTES / 1024} KB`); return }
    try {
      const value = JSON.parse(text)
      if (!value || typeof value !== 'object') { setSampleError('A sample is what the sender posts: an object { … } or a list [ … ]'); return }
      setSampleError(null)
      update((d) => setSlackProperty(d, 'sample', value))
    } catch (e) {
      setSampleError(`Not JSON yet: ${e.message}`)
    }
  }, [update])
  /** One of `samples` (a call a sender really made) becomes the sample. */
  const useSample = useCallback((id) => {
    const hit = (samples || []).find((x) => x.id === id)
    if (hit) setSampleText(JSON.stringify(hit.payload, null, 2))
  }, [samples, setSampleText])

  // ── checks, preview ────────────────────────────────────────────────────
  const validation = useMemo(() => validateSlack(doc, blocks), [doc, blocks])
  const errorsByBlock = useMemo(() => slackErrorsByBlock(doc, validation.errors), [doc, validation])
  const preview = useMemo(() => fillSlack(doc, doc.sample || {}, { draft: true, blocks }), [doc, blocks])
  const groups = useMemo(() => slackBlockGroups(blocks), [blocks])
  /** The sample's values, offered as you type {{ — and its lists, for "Each item". */
  const offered = useMemo(() => samplePaths(doc.sample), [doc.sample])
  const values = useMemo(() => offered.filter((p) => !p.list || p.of).map((p) => ({ name: p.path, label: p.value })), [offered])
  const lists = useMemo(() => offered.filter((p) => p.list && !p.of).map((p) => ({ value: p.path, label: `${p.path} (${p.value})` })), [offered])

  // ── a test, to where the host says ────────────────────────────────────
  const onSendTestRef = useRef(onSendTest); onSendTestRef.current = onSendTest
  const targetRef = useRef(testTarget); targetRef.current = testTarget
  const needsTarget = Boolean(targets)
  const sendTest = useCallback(async () => {
    const current = docRef.current
    if (!onSendTestRef.current || !validateSlack(current, blocks).ok) return
    if (needsTarget && !targetRef.current) { setTestResult({ ok: false, message: 'Choose where the test goes' }); return }
    setTesting(true)
    setTestResult(null)
    try {
      const message = fillSlack(current, current.sample || {}, { blocks })
      await onSendTestRef.current(current, message, targetRef.current)
      setTestResult({ ok: true, message: targetRef.current ? `Test sent to ${targetRef.current.label}` : 'Test sent' })
    } catch (err) {
      setTestResult({ ok: false, message: err.message || 'Could not send the test' })
    } finally {
      setTesting(false)
    }
  }, [blocks, docRef, needsTarget])

  return {
    document: doc, blocks, groups, settings: SLACK_SETTINGS, values, lists,
    selected, selectedBlock, selectedDef: selectedBlock ? blocks[selectedBlock.type] || null : null, select,
    addBlock, setProperty, setMessage, moveBlock, remove, copy, valueOf,
    sampleText, sampleError, setSampleText, samples, useSample,
    validation, errorsByBlock, preview,
    dirty, saving, saveError, savedAt, status: statusOf(validation.ok), save,
    canSendTest: Boolean(onSendTest), sendTest, testing, testResult,
    testTargets: targets, testTarget, setTestTarget
  }
}
