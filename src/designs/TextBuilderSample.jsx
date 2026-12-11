import DesignBar, { SampleBox } from './DesignBar.jsx'
import { ValueText } from './BlockFields.jsx'

// The text designer, drawn: name and Save on top; the message's words on the
// left (type {{ for a value), what a sender would post for the sample in the
// middle, the sample on the right. Presentation only: everything comes from
// useTextBuilder. The middle is fillText's words for the sample — the very
// text that would be sent.

export default function TextBuilderSample({ ctrl, className, style }) {
  const doc = ctrl.document
  const errs = (path) => (ctrl.errorsBy[path] || []).map((e, i) => <div key={i} className="xeplr-factory-prop-error">{e.message}</div>)
  const focusText = () => { const el = document.getElementById('xf-text-words'); if (el) el.focus() }

  return (
    <div className={'xeplr-factory-builder xeplr-factory-email-builder xeplr-factory-text-builder' + (className ? ' ' + className : '')} style={style}>
      <DesignBar ctrl={ctrl} onProblems={focusText} />

      <div className="xeplr-factory-email-body">
        <section className="xeplr-factory-text-words" aria-label="Words and time zone">
          <div className="xeplr-factory-prop">
            <label className="xeplr-factory-prop-label" htmlFor="xf-text-words">The message</label>
            <ValueText id="xf-text-words" multiline rows={10} value={doc.text || ''} values={ctrl.values} onChange={(v) => ctrl.setMessage('text', v)} placeholder={'Order {{order_id}} is now {{current_status}}.\nAmount: {{amount|money}}'} label="The message" />
            <div className="xeplr-factory-prop-help">Plain words; a new line is a new line. Type {'{{'} for a value from the sample, and add a format after it: {'{{amount|money}}'}, {'{{at|datetime}}'}, {'{{name|upper}}'}.</div>
            {errs('text')}
          </div>
          <div className="xeplr-factory-prop">
            <label className="xeplr-factory-prop-label" htmlFor="xf-text-zone">Time zone</label>
            <input id="xf-text-zone" className="xeplr-factory-prop-input" value={doc.timeZone || ''} onChange={(e) => ctrl.setMessage('timeZone', e.target.value.trim())} placeholder="Asia/Kolkata" />
            <div className="xeplr-factory-prop-help">For times sent with a zone (…Z, …+05:30). A time sent with no zone is shown as written.</div>
            {errs('timeZone')}
          </div>
          {errs('name')}
        </section>

        <section className="xeplr-factory-email-stage" aria-label="What is sent, for the sample">
          <div className="xeplr-factory-text-preview">
            <div className="xeplr-factory-text-preview-head">What is sent, for the sample</div>
            {ctrl.preview.text
              ? <div className="xeplr-factory-text-bubble">{ctrl.preview.text}</div>
              : <p className="xeplr-factory-email-empty">Write the message on the left — it shows here filled with the sample.</p>}
          </div>
        </section>

        <aside className="xeplr-factory-panel" aria-label="Sample">
          <SampleBox ctrl={ctrl} id="xf-text-sample" />
          {errs('sample')}
        </aside>
      </div>
    </div>
  )
}
