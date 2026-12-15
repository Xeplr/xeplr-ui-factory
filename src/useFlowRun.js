import { useCallback, useEffect, useRef, useState } from 'react'
import { isAbortError } from './requests.js'

// RUNNING a flow: one screen at a time, and the run decides which.
//
// The browser holds no route through the journey. It asks the run what to
// show, renders that screen, and when the person is finished with it sends
// the values back — the engine tests the arrows leaving that step and answers
// with the next screen, or that the journey is done.
//
// The record itself is saved the ordinary way, by the screen, into its own
// table. What travels with the run is only what the arrows need to decide,
// plus the id of the row that was written.

/**
 * @param flowKey    which flow to run (starting one, or picking up a run)
 * @param runId      an existing run to continue — omit to start one
 * @param startRun   async (flowKey) → { runId, status, stepKey, screen }
 * @param loadRun    async (runId) → { runId, status, stepKey, screen, values, given, previous }
 * @param submitRun  async (runId, values, recordId, action, note) → { status, stepKey, screen }
 *                   (action: the button pressed, when the step has buttons; note: why, when it asks)
 * @param loadScreen async (key) → the screen document
 * @param fetchRecord async ({ screen, id, signal }) → the record — for a step
 *                   that opens one (a case's: `given.recordId`)
 * @param onStep     (step) → void — told each time the run moves, for the address bar
 * @param onFinish   (run) → void — the journey is over
 */
export function useFlowRun({ flowKey, runId, startRun, loadRun, submitRun, loadScreen, fetchRecord, onStep, onFinish } = {}) {
  // `given` is what the flow called this screen with — the step's own input,
  // resolved by the engine (see @xeplr/workflow's screen-show). A field bound
  // to {params.x} is filled from it.
  //
  // `record` is the row a step OPENS: a case's step (a complaint's D2) edits
  // the record the case is for. The engine says which in `given.recordId`;
  // it is read fresh at each step, since the step before may have just saved it.
  const [state, setState] = useState({ loading: true, error: null, runId: runId || null, status: null, stepKey: null, screen: null, document: null, values: null, record: null, given: null, previous: null, buttons: null })
  const [sending, setSending] = useState(false)
  const live = useRef({})
  live.current = { startRun, loadRun, submitRun, loadScreen, fetchRecord, onStep, onFinish, flowKey }
  // One step being opened at a time: a newer one (or leaving) aborts the
  // record read of the one before.
  const opening = useRef(null)
  useEffect(() => () => { if (opening.current) opening.current.abort() }, [])

  /** A step the run reports → the screen to draw. */
  const open = useCallback(async (run) => {
    if (!run) throw new Error('The run said nothing about what to show')
    if (run.status === 'done' || !run.screen) {
      setState((s) => ({ ...s, loading: false, error: null, runId: run.runId || s.runId, status: 'done', stepKey: null, screen: null, document: null }))
      if (live.current.onFinish) live.current.onFinish(run)
      return
    }
    if (!live.current.loadScreen) throw new Error('No loadScreen was provided, so the flow cannot show "' + run.screen + '"')
    if (opening.current) opening.current.abort()
    const ctl = new AbortController()
    opening.current = ctl
    let doc, record
    try {
      ;[doc, record] = await Promise.all([live.current.loadScreen(run.screen), recordOf(run, live.current.fetchRecord, ctl.signal)])
    } catch (err) {
      if (ctl.signal.aborted || isAbortError(err)) return
      throw err
    }
    if (ctl.signal.aborted) return
    setState({
      loading: false, error: null,
      runId: run.runId, status: run.status || 'running', stepKey: run.stepKey, screen: run.screen,
      // previous: what the screens before this one saved, by screen key —
      // what {previous.<screen>.values.<field>} defaults fill from.
      document: doc, values: run.values || null, record, given: run.given || null, previous: run.previous || null,
      // The step's buttons ([{ key, label, tone, note }]); none is one Next.
      buttons: Array.isArray(run.buttons) && run.buttons.length ? run.buttons : null
    })
    if (live.current.onStep) live.current.onStep(run)
  }, [])

  // Start, or pick up where a run got to.
  useEffect(() => {
    let cancelled = false
    setState((s) => ({ ...s, loading: true, error: null }))
    const begin = async () => {
      if (runId) {
        if (!live.current.loadRun) throw new Error('No loadRun was provided')
        return live.current.loadRun(runId)
      }
      if (!live.current.startRun) throw new Error('No startRun was provided')
      return live.current.startRun(live.current.flowKey)
    }
    begin()
      .then((run) => { if (!cancelled) return open(run) })
      .catch((err) => { if (!cancelled) setState((s) => ({ ...s, loading: false, error: err.message || 'The flow could not be opened' })) })
    return () => { cancelled = true }
  }, [flowKey, runId, open])

  /**
   * Done with this screen. The values go to the run, which decides what comes
   * next; `recordId` is the row the screen just saved, so later steps and
   * their arrows can refer to it.
   */
  const submit = useCallback(async (values, recordId, action, note) => {
    if (!live.current.submitRun) throw new Error('No submitRun was provided')
    setSending(true)
    try {
      const next = await live.current.submitRun(state.runId, values || {}, recordId, action, note)
      await open({ runId: state.runId, ...next })
    } catch (err) {
      setState((s) => ({ ...s, error: err.message || 'That could not be sent' }))
      throw err
    } finally {
      setSending(false)
    }
  }, [state.runId, open])

  return { ...state, sending, submit }
}

/**
 * The record a step opens (`given.recordId`), or null. Without a fetchRecord it
 * is the id alone: the form starts empty, but saving still updates that row,
 * never a new one.
 */
async function recordOf(run, fetchRecord, signal) {
  const id = run.given && run.given.recordId
  if (id === undefined || id === null || id === '') return null
  if (!fetchRecord) return { id }
  const rec = await fetchRecord({ screen: run.screen, id, signal })
  if (!rec) throw new Error('The record this step opens (' + id + ') is not there any more, or is not yours to see')
  return rec
}
