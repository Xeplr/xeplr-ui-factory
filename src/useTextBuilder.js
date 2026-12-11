import { useCallback, useMemo, useRef } from 'react'
import { TEXT_SETTINGS, createText, setTextProperty, validateText, fillText, textSamplePaths } from './text.js'
import { useDocumentDraft } from './useDocumentDraft.js'
import { useDesignSample, useDesignTest } from './useDesignParts.js'

// The text designer's controller: a message as plain words with {{values}},
// the sample it is designed against, the preview (the words a sender would
// post for that sample), Save and "Send a test". No JSX:
// designs/TextBuilderSample.jsx draws it; a host with its own design uses
// this hook directly.

/**
 * @param document    the design to edit; omitted → a new empty one
 * @param name        a new design's name (when no document)
 * @param onSave      async (document) → void, from Save; only a valid design
 * @param onChange    (document) → void, every edit
 * @param onSendTest  async (document, message, target) → void; omitted → no "Send a test".
 *                    `message` is fillText's { text }.
 * @param testTargets [{ id, label }] — where a test may go; omitted → the host decides
 * @param samples     [{ id, label, payload }] — what senders really posted
 */
export function useTextBuilder({ document: given, name, onSave, onChange, onSendTest, testTargets = null, samples = [] } = {}) {
  const clearTest = useRef(null)
  const { doc, docRef, update, dirty, saving, saveError, savedAt, save, statusOf } = useDocumentDraft({
    given,
    create: () => createText({ id: 'message', name: name || 'New text message' }),
    validate: validateText,
    onSave,
    onChange,
    onEdit: () => clearTest.current?.()
  })
  const test = useDesignTest({
    docRef,
    isValid: (d) => validateText(d).ok,
    fill: (d) => fillText(d, d.sample || {}),
    onSendTest,
    testTargets
  })
  clearTest.current = test.clearTestResult

  const setMessage = useCallback((path, value) => update((d) => setTextProperty(d, path, value)), [update])
  const sample = useDesignSample({ given, initial: doc.sample, samples, setSample: (v) => update((d) => setTextProperty(d, 'sample', v)) })

  const validation = useMemo(() => validateText(doc), [doc])
  const preview = useMemo(() => fillText(doc, doc.sample || {}, { draft: true }), [doc])
  /** The sample's values, offered as you type {{. */
  const values = useMemo(() => textSamplePaths(doc.sample).map((p) => ({ name: p.path, label: p.value })), [doc.sample])
  /** Problems by setting: { name: [...], text: [...], … }. */
  const errorsBy = useMemo(() => {
    const out = {}
    validation.errors.forEach((e) => { (out[e.path] = out[e.path] || []).push(e) })
    return out
  }, [validation])

  return {
    document: doc, settings: TEXT_SETTINGS, values, setMessage,
    sampleText: sample.sampleText, sampleError: sample.sampleError, setSampleText: sample.setSampleText, samples: sample.samples, useSample: sample.useSample,
    validation, errorsBy, preview,
    dirty, saving, saveError, savedAt, status: statusOf(validation.ok), save,
    canSendTest: test.canSendTest, sendTest: test.sendTest, testing: test.testing, testResult: test.testResult,
    testTargets: test.testTargets, testTarget: test.testTarget, setTestTarget: test.setTestTarget
  }
}
