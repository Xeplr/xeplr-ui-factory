import { useCallback, useEffect, useRef, useState } from 'react'
import { MAX_SAMPLE_BYTES } from './slack.js'

// The message designers' shared parts (Slack, text): the sample a design is
// made against, and "Send a test". No JSX; each designer's controller
// composes them with useDocumentDraft.

/**
 * The sample: what a sender posts, typed or pasted as JSON. The words typed
 * are kept as typed until they read as JSON; only then do they become the
 * design's sample (so a half-pasted sample never clears it).
 *
 * @param given        the document handed in (a different one shows its own sample)
 * @param initial      the draft's sample when the hook starts
 * @param setSample    (value | undefined) → void: the draft's sample changes
 * @param samples      [{ id, label, payload }] — calls senders really made
 */
export function useDesignSample({ given, initial, setSample, samples = [] }) {
  const [sampleText, setSampleTextState] = useState(() => (initial === undefined ? '' : JSON.stringify(initial, null, 2)))
  const [sampleError, setSampleError] = useState(null)
  useEffect(() => {
    if (!given) return
    setSampleTextState(given.sample === undefined ? '' : JSON.stringify(given.sample, null, 2))
    setSampleError(null)
  }, [given])
  const setRef = useRef(setSample); setRef.current = setSample
  const setSampleText = useCallback((text) => {
    setSampleTextState(text)
    if (!String(text).trim()) { setSampleError(null); setRef.current(undefined); return }
    if (String(text).length > MAX_SAMPLE_BYTES) { setSampleError(`A sample must be under ${MAX_SAMPLE_BYTES / 1024} KB`); return }
    try {
      const value = JSON.parse(text)
      if (!value || typeof value !== 'object') { setSampleError('A sample is what the sender posts: an object { … } or a list [ … ]'); return }
      setSampleError(null)
      setRef.current(value)
    } catch (e) {
      setSampleError(`Not JSON yet: ${e.message}`)
    }
  }, [])
  /** One of `samples` (a call a sender really made) becomes the sample. */
  const useSample = useCallback((id) => {
    const hit = (samples || []).find((x) => x.id === id)
    if (hit) setSampleText(JSON.stringify(hit.payload, null, 2))
  }, [samples, setSampleText])
  return { sampleText, sampleError, setSampleText, samples, useSample }
}

/**
 * "Send a test": the design, filled with its sample, to where the host says.
 *
 * @param docRef       the draft's ref (useDocumentDraft)
 * @param isValid      (doc) → boolean
 * @param fill         (doc) → the message a sender posts
 * @param onSendTest   async (doc, message, target) → void; omitted → no test
 * @param testTargets  [{ id, label }] — where a test may go; omitted → the host decides
 */
export function useDesignTest({ docRef, isValid, fill, onSendTest, testTargets = null }) {
  const [testing, setTesting] = useState(false)
  const [chosenTarget, setTestTarget] = useState(null)
  const [testResult, setTestResult] = useState(null)
  // The target chosen, while it is still offered; else the first offered.
  const targets = Array.isArray(testTargets) ? testTargets : null
  const testTarget = targets ? (targets.find((t) => t.id === chosenTarget) || targets[0] || null) : null

  const onSendTestRef = useRef(onSendTest); onSendTestRef.current = onSendTest
  const targetRef = useRef(testTarget); targetRef.current = testTarget
  const isValidRef = useRef(isValid); isValidRef.current = isValid
  const fillRef = useRef(fill); fillRef.current = fill
  const needsTarget = Boolean(targets)
  const sendTest = useCallback(async () => {
    const current = docRef.current
    if (!onSendTestRef.current || !isValidRef.current(current)) return
    if (needsTarget && !targetRef.current) { setTestResult({ ok: false, message: 'Choose where the test goes' }); return }
    setTesting(true)
    setTestResult(null)
    try {
      await onSendTestRef.current(current, fillRef.current(current), targetRef.current)
      setTestResult({ ok: true, message: targetRef.current ? `Test sent to ${targetRef.current.label}` : 'Test sent' })
    } catch (err) {
      setTestResult({ ok: false, message: err.message || 'Could not send the test' })
    } finally {
      setTesting(false)
    }
  }, [docRef, needsTarget])

  return {
    canSendTest: Boolean(onSendTest), sendTest, testing, testResult, clearTestResult: () => setTestResult(null),
    testTargets: targets, testTarget, setTestTarget
  }
}
