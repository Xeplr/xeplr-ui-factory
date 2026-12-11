import { useCallback, useMemo, useRef } from 'react'
import {
  SLACK_BLOCKS, SLACK_SETTINGS, createSlack, addSlackBlock, setSlackBlockProps, moveSlackBlock, removeSlackBlock,
  copySlackBlock, findSlackBlock, setSlackProperty, validateSlack, slackErrorsByBlock, fillSlack, slackBlockGroups, samplePaths
} from './slack.js'
import { getAtPath } from './propertyPath.js'
import { useUrlSelection } from './useUrlPlaces.js'
import { useDocumentDraft } from './useDocumentDraft.js'
import { useDesignSample, useDesignTest } from './useDesignParts.js'

// The Slack message designer's controller: the message being made, the
// sample it is designed against, which block is selected, every change, and
// the preview — the message Slack would be sent for the sample. No JSX:
// designs/SlackBuilderSample.jsx draws it; a host with its own design uses
// this hook directly. The draft and Save are useDocumentDraft's; the sample and the test
// are useDesignParts' (shared with the text designer).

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
  const clearTest = useRef(null)
  const validate = useCallback((d) => validateSlack(d, blocks), [blocks])
  const { doc, docRef, update, dirty, saving, saveError, savedAt, save, statusOf } = useDocumentDraft({
    given,
    create: () => createSlack({ id: 'message', name: name || 'New Slack message' }),
    validate,
    onSave,
    onChange,
    onEdit: () => clearTest.current?.()
  })
  const test = useDesignTest({
    docRef,
    isValid: (d) => validateSlack(d, blocks).ok,
    fill: (d) => fillSlack(d, d.sample || {}, { blocks }),
    onSendTest,
    testTargets
  })
  clearTest.current = test.clearTestResult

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

  // ── the sample: what a sender posts ───────────────────────────────────
  const sample = useDesignSample({ given, initial: doc.sample, samples, setSample: (v) => update((d) => setSlackProperty(d, 'sample', v)) })

  // ── checks, preview ────────────────────────────────────────────────────
  const validation = useMemo(() => validateSlack(doc, blocks), [doc, blocks])
  const errorsByBlock = useMemo(() => slackErrorsByBlock(doc, validation.errors), [doc, validation])
  const preview = useMemo(() => fillSlack(doc, doc.sample || {}, { draft: true, blocks }), [doc, blocks])
  const groups = useMemo(() => slackBlockGroups(blocks), [blocks])
  /** The sample's values, offered as you type {{ — and its lists, for "Each item". */
  const offered = useMemo(() => samplePaths(doc.sample), [doc.sample])
  const values = useMemo(() => offered.filter((p) => !p.list || p.of).map((p) => ({ name: p.path, label: p.value })), [offered])
  const lists = useMemo(() => offered.filter((p) => p.list && !p.of).map((p) => ({ value: p.path, label: `${p.path} (${p.value})` })), [offered])

  return {
    document: doc, blocks, groups, settings: SLACK_SETTINGS, values, lists,
    selected, selectedBlock, selectedDef: selectedBlock ? blocks[selectedBlock.type] || null : null, select,
    addBlock, setProperty, setMessage, moveBlock, remove, copy, valueOf,
    sampleText: sample.sampleText, sampleError: sample.sampleError, setSampleText: sample.setSampleText, samples: sample.samples, useSample: sample.useSample,
    validation, errorsByBlock, preview,
    dirty, saving, saveError, savedAt, status: statusOf(validation.ok), save,
    canSendTest: test.canSendTest, sendTest: test.sendTest, testing: test.testing, testResult: test.testResult,
    testTargets: test.testTargets, testTarget: test.testTarget, setTestTarget: test.setTestTarget
  }
}
