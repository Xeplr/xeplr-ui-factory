import { useEffect } from 'react'

// The message designers' bar (email, Slack, text): the design's name, whether it is
// saved, its problems, where a test goes, "Send a test" and Save. Asks before
// the page is left with changes not saved. Presentation only: everything
// comes from the designer's controller (`ctrl`).

const STATUS = {
  idle: '',
  unsaved: 'Unsaved changes',
  saving: 'Saving…',
  saved: 'Saved',
  invalid: 'Fix the problems to save',
  error: 'Not saved'
}

/**
 * @prop ctrl         useEmailBuilder / useSlackBuilder / useTextBuilder
 * @prop placeholder  the name box's
 * @prop onProblems   () → void, the problems button (e.g. select the first bad block)
 */
export default function DesignBar({ ctrl, placeholder = 'Message name, e.g. Shipment update', onProblems }) {
  const doc = ctrl.document
  const problems = ctrl.validation.errors

  useEffect(() => {
    if (!ctrl.dirty) return undefined
    function ask(e) { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [ctrl.dirty])

  return (
    <header className="xeplr-factory-bar">
      <input
        className="xeplr-factory-name"
        value={doc.name || ''}
        onChange={(e) => ctrl.setMessage('name', e.target.value)}
        placeholder={placeholder}
        aria-label="Message name"
      />
      <div className={`xeplr-factory-bar-status xeplr-factory-bar-status--${ctrl.status}`} role="status" aria-live="polite">
        {ctrl.status === 'error' ? `Not saved — ${ctrl.saveError}` : STATUS[ctrl.status]}
      </div>
      {problems.length > 0 && (
        <button type="button" className="xeplr-factory-problems" title={problems.map((x) => x.message).join('\n')} onClick={() => onProblems && onProblems()}>
          {problems.length} problem{problems.length === 1 ? '' : 's'}
        </button>
      )}
      {ctrl.testResult && (
        <span className={ctrl.testResult.ok ? 'xeplr-factory-email-test-ok' : 'xeplr-factory-email-test-error'} role="status">{ctrl.testResult.message}</span>
      )}
      {ctrl.canSendTest && ctrl.testTargets && (
        <select
          className="xeplr-factory-slack-test-target"
          value={ctrl.testTarget ? ctrl.testTarget.id : ''}
          onChange={(e) => ctrl.setTestTarget(e.target.value)}
          aria-label="Where the test goes"
          title="Where the test goes"
        >
          {!ctrl.testTargets.length && <option value="">No channel to send to</option>}
          {ctrl.testTargets.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      )}
      {ctrl.canSendTest && (
        <button type="button" className="xeplr-factory-secondary" onClick={ctrl.sendTest} disabled={ctrl.testing || !ctrl.validation.ok} title={ctrl.validation.ok ? 'Send it, filled with the sample' : 'Fix the problems first'}>
          {ctrl.testing ? 'Sending…' : 'Send a test'}
        </button>
      )}
      {(ctrl.dirty || ctrl.status === 'error') && (
        <button type="button" className="xeplr-factory-primary" onClick={ctrl.save} disabled={ctrl.saving || !ctrl.validation.ok} title={ctrl.validation.ok ? 'Save this message' : 'Fix the problems first'}>
          {ctrl.status === 'error' ? 'Try saving again' : ctrl.saving ? 'Saving…' : 'Save'}
        </button>
      )}
    </header>
  )
}

/** The sample: JSON typed in — and, with `offerCalls`, a call a sender made. */
export function SampleBox({ ctrl, id, offerCalls = true, label = 'Sample (what the sender posts)', placeholder = '{ "order_id": "SR-1042", "amount": 1499 }', help = 'Type {{ in any words to put one of its values in.' }) {
  return (
    <div className="xeplr-factory-prop">
      <label className="xeplr-factory-prop-label" htmlFor={id}>{label}</label>
      {offerCalls && ctrl.samples.length > 0 && (
        <select className="xeplr-factory-prop-input" value="" onChange={(e) => { if (e.target.value) ctrl.useSample(e.target.value) }} aria-label="Use a call a sender made">
          <option value="">Use a call a sender made…</option>
          {ctrl.samples.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      )}
      <textarea id={id} className="xeplr-factory-prop-input xeplr-factory-slack-sample" rows={14} spellCheck={false} value={ctrl.sampleText} onChange={(e) => ctrl.setSampleText(e.target.value)} placeholder={placeholder} />
      <div className="xeplr-factory-prop-help">{help}</div>
      {ctrl.sampleError && <div className="xeplr-factory-prop-error">{ctrl.sampleError}</div>}
    </div>
  )
}
