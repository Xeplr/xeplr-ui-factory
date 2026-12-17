import { useEffect, useRef, useState } from 'react'
import { useFactoryBuilder } from './useFactoryBuilder.js'
import { useEmailBuilder } from './useEmailBuilder.js'
import { useSlackBuilder } from './useSlackBuilder.js'
import { useTextBuilder } from './useTextBuilder.js'
import { useFactoryScreen } from './useFactoryScreen.js'
import { useFlowRun } from './useFlowRun.js'
import { useFlowBuilder } from './useFlowBuilder.js'
import { useFormFields } from './useFormFields.js'
import { useScreenEvents } from './useScreenEvents.js'
import { useFunctionCatalog } from './useFunctionCatalog.js'
import { useUrlTab } from './useUrlPlaces.js'
import { loadScreens } from './screenSource.js'
import { EMAIL_KIND, createEmail } from './email.js'
import { SLACK_KIND } from './slack.js'
import { TEXT_KIND } from './text.js'
import { testTargetsOf } from './slacks.js'
import { BuilderSample, ScreenSample, ScreenModal, ScreenSide, FlowRunnerSample, FlowBuilderSample, FlowDesignerSample, EmailBuilderSample, SlackBuilderSample, TextBuilderSample } from './designs/index.js'

/**
 * The builder, ready-made. Saves itself — there is no Save button.
 *
 * @prop document     the screen to edit (omit for a new one)
 * @prop name         name for a new screen
 * @prop onSave       async (document) → void — called automatically after edits, only with a valid document
 * @prop onChange     (document) → void — every edit
 * @prop onPublish    async (document) → { version } — shows a Publish button; throw to refuse, with `detail` to show (e.g. the migration to run)
 * @prop listTables   async () → [{ id, name }] | string[] — for "Saves to", lists and table dropdowns
 * @prop fetchOptions async ({ table }) → [{ id, name }] — Preview with real options
 * @prop fetchRecords async ({ source }) → records — Preview with real records
 * @prop lockedNames  field names that are already columns of the table — shown read-only
 * @prop screens      [{ id, name, document? }] — other screens: "Edit in" choices, and Preview's popups
 * @prop controls     control registry (default: built-ins)
 * @prop urlKey       keep the selected control and open steps in the URL (<urlKey>Selected, <urlKey>Steps)
 */
export function FactoryBuilder(props) {
  const ctrl = useFactoryBuilder(props)
  // The app's forms and their fields, for a field's "Fill in from".
  const forms = useFormFields(props.screenApi)
  return (
    <BuilderSample
      ctrl={ctrl}
      forms={forms}
      className={props.className}
      style={props.style}
      // So a child table made here can be designed here — see the modal in
      // BuilderSample. Supplied by createFactoryApi's builderProps.
      screenApi={props.screenApi}
      renderPreview={(doc) => (
        // Preview never writes: onSave/onDelete are left out on purpose.
        <FactoryScreen
          document={doc}
          fetchOptions={props.fetchOptions}
          fetchRecords={props.fetchRecords}
          screens={Object.fromEntries((props.screens || []).filter((s) => s.document).map((s) => [s.id, s.document]))}
          controls={props.controls}
        />
      )}
    />
  )
}

/**
 * The email designer, ready-made: useEmailBuilder + EmailBuilderSample.
 *
 * @prop document    the email (kind 'xeplr-email'); omitted → a new one
 * @prop onSave      async (document) → void — from Save, only a valid email
 * @prop onSendTest  async (document, { subject, html, text }) → void — "Send me a test"; omitted → not offered
 * @prop values      [{ name, label? }] — the {{values}} filled at send time, offered as you type {{
 * @prop blocks      the block registry (withBlocks adds a host's own)
 * @prop urlKey      where the selected block and Desktop/Phone live in the URL
 * @prop design      your own design: ({ ctrl }) → JSX (default EmailBuilderSample)
 */
export function EmailBuilder({ design: Design = EmailBuilderSample, className, style, ...props }) {
  const ctrl = useEmailBuilder(props)
  return <Design ctrl={ctrl} className={className} style={style} />
}

/**
 * The Slack message designer, ready-made: useSlackBuilder + SlackBuilderSample.
 * Storage is the host's, as the email designer's.
 *
 * @prop document    the message (kind 'xeplr-slack'); omitted → a new one
 * @prop onSave      async (document) → void — from Save, only a valid message
 * @prop onSendTest  async (document, message) → void — "Send a test", filled with the sample; omitted → not offered
 * @prop samples     [{ id, label, payload }] — calls senders really made, offered as the sample
 * @prop urlKey      where the selected block lives in the URL
 * @prop design      your own design: ({ ctrl }) → JSX (default SlackBuilderSample)
 */
export function SlackBuilder({ design: Design = SlackBuilderSample, className, style, ...props }) {
  const ctrl = useSlackBuilder(props)
  return <Design ctrl={ctrl} className={className} style={style} />
}

/**
 * The text designer, ready-made: useTextBuilder + TextBuilderSample. A
 * message as plain words with {{values}}, for any sender (Slack today).
 * Storage is the host's.
 *
 * @prop document    the design (kind 'xeplr-text'); omitted → a new one
 * @prop onSave      async (document) → void — from Save, only a valid design
 * @prop onSendTest  async (document, { text }, target) → void — "Send a test", filled with the sample; omitted → not offered
 * @prop testTargets [{ id, label }] — where a test may go
 * @prop samples     [{ id, label, payload }] — calls senders really made, offered as the sample
 * @prop design      your own design: ({ ctrl }) → JSX (default TextBuilderSample)
 */
export function TextBuilder({ design: Design = TextBuilderSample, className, style, ...props }) {
  const ctrl = useTextBuilder(props)
  return <Design ctrl={ctrl} className={className} style={style} />
}

/**
 * A saved screen, running. Saves itself in the background — there is no submit.
 *
 * @prop document     a screen document (an invalid one renders its problems, loudly)
 * @prop record       the record to open (omit for a new one)
 * @prop recordKey    the id field on a record (default 'id')
 * @prop onSave       async (values, { id, source, document }) → the saved record, with its id
 * @prop fetchOptions async ({ table }) → [{ id, name }] — rows for table dropdowns
 * @prop fetchRecords async ({ source }) → records — rows for lists
 * @prop fetchRecord  async ({ screen, id }) → record — Edit loads the record fresh
 * @prop onDelete     async ({ id, source, record }) → void
 * @prop onChange     (values) → void
 * @prop uploadFile   async (file, { screen, field }) → { path } — a file field's upload
 * @prop readFile     async (path) → Blob — an attached file's bytes, for a picture's preview
 * @prop screens      { id → document } — the screens a list's Edit / New open in a popup
 * @prop loadScreen   async (id) → document — for screens not in `screens`
 * @prop controls     control registry (default: built-ins)
 * @prop hooks        your FactoryHooks subclass (get / save / delete / actions) — also used by the popup
 * @prop urlKey       keep the open step of each stepper in the URL (<urlKey>Steps); never passed to the popup
 * @prop creators     { name → { title?, width?, render({ params, done(made), cancel }) } } — what a box's
 *                    "＋ New" (`addNew: [{ creator: name }]`) draws in its popup: a designer, a connection
 *                    form. `done({ id, name })` for a dropdown, `done({ value, label })` for an autocomplete
 *                    picks the new one. Passed on to the popup's screen too.
 * @prop recording    { session: { questions, who? }, start, sendChunk, log, finish } — a recorder control's
 *                    questions and where its video goes (recorder.js). Never passed to a popup.
 * @prop readOnly     true for someone who may only look (a studio's client): fields read as words; no
 *                    Save, buttons, + New, delete or row functions. A feed's comments and card buttons
 *                    stay — the server offers them per person. Passed on to popups and subforms. The
 *                    server must still refuse their saves (a beforeSave event).
 */
export function FactoryScreen(props) {
  const ctrl = useFactoryScreen(props)
  // Whether the popup's form holds unsaved changes — its × asks before
  // dropping them, as its Cancel does.
  const popupDirty = useRef(false)
  const closePopup = () => {
    // eslint-disable-next-line no-alert
    if (popupDirty.current && typeof window !== 'undefined' && !window.confirm('Discard your unsaved changes?')) return
    popupDirty.current = false
    ctrl.closeEditor()
  }
  return (
    <ScreenSample
      ctrl={ctrl}
      className={props.className}
      style={props.style}
      // A form inside this one: the same component again, saving into its own
      // table, checked and saved by this one's Save (see useFactoryScreen).
      // Keyed by the form, never by this record's id — a new record's first
      // save changes that id while the subform is being saved.
      renderSubform={(node, sub) => (
        <FactoryScreen
          key={`${node.id}:${sub.document.id}`}
          document={sub.document}
          record={sub.record || undefined}
          link={node.props.belongsTo}
          readOnly={props.readOnly}
          onReady={(api) => ctrl.registerSubform(node.id, api)}
          onDirtyChange={(d) => ctrl.subformDirty(node.id, d)}
          recordKey={props.recordKey}
          onSave={props.onSave}
          fetchOptions={props.fetchOptions}
          fetchRecord={props.fetchRecord}
          fetchRecords={props.fetchRecords}
          onDelete={props.onDelete}
          uploadFile={props.uploadFile}
          fileUrl={props.fileUrl}
          readFile={props.readFile}
          suggest={props.suggest}
          screens={props.screens}
          loadScreen={props.loadScreen}
          controls={props.controls}
          hooks={props.hooks}
          creators={props.creators}
        />
      )}
      renderCreator={(adding) => {
        const made = adding.item.creator && props.creators ? props.creators[adding.item.creator] : null
        const title = (made && made.title) || adding.item.label.replace(/^＋\s*/, '')
        return (
          <ScreenModal title={title} width={(made && made.width) || 560} onClose={ctrl.cancelAdd}>
            {made
              ? made.render({ params: adding.item.params || {}, done: ctrl.finishAdd, cancel: ctrl.cancelAdd })
              : <div className="xeplr-factory-invalid" role="alert">This app does not offer “{adding.item.creator}” — give FactoryScreen <code>creators</code> with it.</div>}
          </ScreenModal>
        )
      }}
      // Another row clicked while one is open beside the list: its unsaved changes are asked about.
      canLeavePopup={() => {
        // eslint-disable-next-line no-alert
        if (popupDirty.current && typeof window !== 'undefined' && !window.confirm('Discard your unsaved changes?')) return false
        popupDirty.current = false
        return true
      }}
      renderPopup={(popup) => {
        // A list with openIn 'side' reads the row beside it; any other, a popup over it.
        const Frame = popup.side ? ScreenSide : ScreenModal
        return (
        <Frame
          title={popup.document ? [popup.document.name, popup.label].filter(Boolean).join(' · ') : (popup.error ? 'Could not open' : 'Loading…')}
          width={popup.document ? popup.document.width : undefined}
          onClose={closePopup}
        >
          {popup.error && <div className="xeplr-factory-invalid" role="alert">{popup.error}</div>}
          {popup.loading && <div className="xeplr-factory-hint">Loading…</div>}
          {popup.document && (
            // The same component, one level down. Its Save refreshes the list
            // behind the popup and closes it; Cancel closes it unsaved.
            <FactoryScreen
              key={`${popup.screenId}:${popup.record ? popup.record[ctrl.recordKey] : 'new'}`}
              document={popup.document}
              record={popup.record}
              // What the sub-table calls it with: the column pointing back at
              // the record this list is on. Hidden on the form when the
              // screen says a field is filled in by whoever opens it.
              params={popup.params || undefined}
              // A row opened from a read-only screen is read-only too.
              readOnly={props.readOnly}
              recordKey={props.recordKey}
              onSave={ctrl.popupSave}
              fetchOptions={props.fetchOptions}
              fetchRecord={props.fetchRecord}
              fetchRecords={props.fetchRecords}
              onDelete={props.onDelete}
              // A file field in the popup uploads like one on the page.
              uploadFile={props.uploadFile}
              fileUrl={props.fileUrl}
              readFile={props.readFile}
              // A screen of buttons opened from a row — Packed on a card —
              // presses on the server like one on the page.
              pressButton={props.pressButton}
              uploadButtonFile={props.uploadButtonFile}
              buttonOptions={props.buttonOptions}
              fetchRows={props.fetchRows}
              suggest={props.suggest}
              fetchRowDetails={props.fetchRowDetails}
              // A record's view — its details and comments — reads them like the page.
              fetchFeed={props.fetchFeed}
              fetchDetails={props.fetchDetails}
              onButtonDone={ctrl.popupPressed}
              screens={props.screens}
              loadScreen={props.loadScreen}
              controls={props.controls}
              hooks={props.hooks}
              creators={props.creators}
              onDone={() => { popupDirty.current = false; ctrl.closeEditor() }}
              onDirtyChange={(d) => { popupDirty.current = d }}
            />
          )}
        </Frame>
        )
      }}
    />
  )
}

/**
 * A FLOW, running: one screen at a time, and the run decides which comes next.
 *
 * The journey is not in this page. It asks the run what to show, renders that
 * screen — which saves itself into its own table, as anywhere else — and hands
 * back what was filled in; the arrows leaving that step decide the rest.
 *
 * @prop flowKey    the flow to start
 * @prop runId      a run to pick up instead of starting one
 * @prop startRun   async (flowKey) → { runId, status, stepKey, screen }
 * @prop loadRun    async (runId) → { runId, status, stepKey, screen, values }
 * @prop submitRun  async (runId, values, recordId) → { status, stepKey, screen }
 * @prop onStep     (step) → void — each move, for the address bar
 * @prop onFinish   (run) → void — the journey is over
 * @prop renderDone what to show at the end (default: a plain "All done")
 * Everything a screen needs — loadScreen, onSave, fetchOptions, uploadFile… —
 * is passed straight through, so `{...factory.screenProps}` covers it.
 */
export function FlowRunner(props) {
  const run = useFlowRun(props)
  const screen = useFactoryScreen({
    ...props,
    document: run.document || EMPTY_SCREEN,
    // The record the step opens (a case's), else what the run kept for it.
    record: run.record || run.values || undefined,
    // What the flow called this screen with — its step's own input, resolved
    // by the engine. A field bound to {params.x} is filled from here.
    params: run.given || undefined,
    // What the screens before this one saved, by screen key — a field bound to
    // {previous.<screen>.values.<field>} is filled from here.
    previous: run.previous || undefined
  })
  return (
    <FlowRunnerSample
      run={run}
      screen={screen}
      title={props.title}
      renderDone={props.renderDone}
      className={props.className}
      style={props.style}
    />
  )
}

// A screen the runner can hold before the run has said what to show. Valid, so
// the controller has nothing to complain about, and never drawn.
const EMPTY_SCREEN = {
  kind: 'xeplr-screen', version: 1, id: 'flow_waiting', name: 'Waiting',
  units: 'fraction', aspect: 1, width: 800, nodes: []
}

/**
 * The FLOW designer, ready-made: screens on a canvas, arrows between them.
 *
 * Saves itself once what is drawn makes sense; Publish is deliberate, because
 * a published flow is what people walk through.
 *
 * @prop flow       the flow to edit (omit for a new one)
 * @prop name       name for a new flow
 * @prop screens    [{ id, name }] — the published screens a step can show
 * @prop loadScreen async (id) → the screen document, so an arrow can offer its fields
 * @prop onSave     async (flow) → void
 * @prop onPublish  async (key) → void
 * @prop onChange   (flow) → void
 * @prop urlKey     keep the selected step in the URL (<urlKey>Selected)
 */
export function FlowBuilder(props) {
  const ctrl = useFlowBuilder(props)
  return <FlowBuilderSample ctrl={ctrl} className={props.className} style={props.style} />
}

/**
 * The FLOW designer as a list — the screens of a journey down the left; for
 * the one picked, its form (Form design), the app's functions that run around
 * its records (Events) and where it goes next (Navigation). The design is
 * FlowDesignerSample; its controllers are useFlowBuilder, useScreenEvents and
 * useFunctionCatalog, for a custom design to use directly.
 *
 * @prop flow, name, screens, loadScreen, onSave, onPublish, onChange  as FlowBuilder
 * @prop listFunctions  async () → [{ name, event, description }] — the app's registered functions
 * @prop loadDraft      async (screenId) → { document } — a step's screen, to set its events
 * @prop saveDraft      async (document) → void
 * @prop publishScreen  async (document) → { version } — makes a screen's events take effect
 * @prop builderProps   what FactoryBuilder needs for the Form design tab (createFactoryApi's builderProps)
 * @prop urlKey         keep the selected step and tab in the URL (<urlKey>Selected, <urlKey>Tab)
 */
export function FlowDesigner(props) {
  const ctrl = useFlowBuilder(props)
  const catalog = useFunctionCatalog({ listFunctions: props.listFunctions })
  // The step open on the right: the one picked, else the first — a journey
  // opened with nothing in the URL shows its start, not a blank page.
  const step = ctrl.selectedStep || ctrl.flow.steps[0] || null
  const events = useScreenEvents({
    screen: step ? step.screen : null,
    loadDraft: props.loadDraft,
    saveDraft: props.saveDraft,
    publish: props.publishScreen,
    functions: catalog.functions
  })
  const [tab, setTab] = useUrlTab(props.urlKey, 'settings')
  return (
    <FlowDesignerSample
      ctrl={ctrl}
      step={step}
      events={events}
      catalog={catalog}
      tab={tab}
      onTab={setTab}
      className={props.className}
      style={props.style}
      renderFormDesign={() => (events.document ? (
        <FactoryBuilder
          key={events.document.id}
          {...(props.builderProps || {})}
          document={events.document}
          // One draft, two editors: the builder's changes become the
          // document Events sets functions on (useScreenEvents.adopt).
          onChange={events.adopt}
          screens={(props.screens || []).map((s) => ({ id: s.id, name: s.name }))}
        />
      ) : (
        <div className="xeplr-factory-hint">{events.error || 'Opening the screen…'}</div>
      ))}
    />
  )
}

/**
 * <FlowDesigner>, wired to an app's two API clients — what an app's
 * /configure/flows/:key page renders, so the wiring lives here and not, copied
 * and drifting, in every generated app.
 *
 * Loads the flow and the app's FORMS (screens with fields of their own — a
 * step shows one to be filled in) and hands everything else straight on.
 *
 * @prop factory   createFactoryApi(…) — screens, drafts, publish, the app's functions
 * @prop flows     createFlowsApi(…) — load, save, publish the flow
 * @prop flowKey   the flow to open
 * @prop urlKey    keep the selected step and tab in the URL
 */
/**
 * ONE EMAIL TEMPLATE, DESIGNED — the email designer over a host's template
 * store (createEmailApi). Opens the template named `name`, or a new one by
 * that name; Save stores the design (the server checks it again).
 *
 * @param api     createEmailApi({ fetch: authFetch, base })
 * @param name    the template's name — what a workflow's "Send email" picks
 * @param values  [{ name, label? }] offered as you type {{ — default: the
 *                template's own, plus unsubscribeLink
 * @param onSendTest, testTargets, samples, design, urlKey — as <EmailBuilder> (useEmailBuilder)
 */
export function EmailDesignerPage({ api, name, values, onSendTest, testTargets, samples, urlKey, design, className, style }) {
  const [state, setState] = useState(null)   // { id, document, values }
  const [error, setError] = useState(null)
  const idRef = useRef(null)                 // the template's id once it is saved
  useEffect(() => {
    const stop = new AbortController()
    setState(null); setError(null)
    api.loadEmail(name, { signal: stop.signal }).then((t) => {
      const doc = t && t.document && t.document.kind === EMAIL_KIND ? t.document : createEmail({ id: 'email', name, subject: '' })
      const own = ((t && t.variables) || []).map((v) => ({ name: v.name, label: v.description || undefined }))
      idRef.current = t ? t.id : null
      setState({ id: t ? t.id : null, document: doc, values: own })
    }, (e) => { if (!stop.signal.aborted) setError(e.message || `Could not open "${name}"`) })
    return () => stop.abort()
  }, [api, name])

  if (error) return <div className="xeplr-factory-invalid" role="alert">{error}</div>
  if (!state) return <div className="xeplr-factory-hint">Opening the email…</div>
  const offered = values || mergeValues(state.values, [{ name: 'unsubscribeLink', label: 'Unsubscribe link (filled in for each person)' }])
  return (
    <EmailBuilder
      document={state.document}
      values={offered}
      onSave={async (doc) => {
        const saved = await api.saveEmail({ id: idRef.current || undefined, name, document: { ...doc, name } })
        idRef.current = saved.id
      }}
      onSendTest={onSendTest}
      testTargets={testTargets}
      samples={samples}
      urlKey={urlKey}
      design={design}
      className={className}
      style={style}
    />
  )
}

/**
 * A Slack message design, opened and saved through the host's routes
 * (`createSlackApi`): the designer with what senders really posted offered as
 * samples, and "Send a test" to a channel the host's bots see.
 *
 * @prop api      createSlackApi({ fetch, base })
 * @prop id       the design to open; omitted → a new one (saved on first Save)
 * @prop name     a new design's name
 * @prop onSaved  (design) → void — after each save; a new design has its id now
 *                (the host puts it in its address)
 * @prop urlKey, design, className, style — as SlackBuilder's
 */
export function SlackDesignerPage(props) {
  return <StoredDesign {...props} kind={SLACK_KIND} Builder={SlackBuilder} />
}

/**
 * A text design, opened and saved through the host's routes
 * (`createTextApi`): the text designer with what senders really posted
 * offered as samples, and "Send a test" to a channel the host's bots see.
 * Props as SlackDesignerPage's.
 */
export function TextDesignerPage(props) {
  return <StoredDesign {...props} kind={TEXT_KIND} Builder={TextBuilder} />
}

// One design by id through createDesignApi: open, samples, test channels,
// save (a new one gets its id on first Save), test.
function StoredDesign({ api, id, name, onSaved, urlKey, design, className, style, kind, Builder }) {
  const [state, setState] = useState(null)   // { document }
  const [samples, setSamples] = useState([])
  const [targets, setTargets] = useState(null)
  const [error, setError] = useState(null)
  const idRef = useRef(id || null)
  const savedRef = useRef(onSaved); savedRef.current = onSaved

  useEffect(() => {
    const stop = new AbortController()
    const opts = { signal: stop.signal }
    setState(null); setError(null)
    idRef.current = id || null
    const opening = id ? api.loadDesign(id, opts) : Promise.resolve(null)
    opening.then((d) => {
      if (id && !d) throw new Error('This design was deleted')
      setState({ document: d && d.document && d.document.kind === kind ? d.document : null })
    }).catch((e) => { if (!stop.signal.aborted) setError(e.message || 'Could not open the design') })
    // Samples and channels are extras: the designer opens without them.
    api.samples(opts).then(setSamples, () => {})
    api.channels(opts).then((c) => setTargets(testTargetsOf(c.channels)), () => setTargets([]))
    return () => stop.abort()
  }, [api, id, kind])

  if (error) return <div className="xeplr-factory-invalid" role="alert">{error}</div>
  if (!state) return <div className="xeplr-factory-hint">Opening the design…</div>
  return (
    <Builder
      document={state.document || undefined}
      name={name}
      samples={samples}
      testTargets={targets || []}
      onSave={async (doc) => {
        const saved = await api.saveDesign({ id: idRef.current || undefined, document: doc })
        idRef.current = saved.id
        if (savedRef.current) savedRef.current(saved)
      }}
      onSendTest={(doc, message, target) => api.sendTest({ document: doc, payload: doc.sample || {}, connectionId: target.connectionId, channelId: target.channelId })}
      urlKey={urlKey}
      design={design}
      className={className}
      style={style}
    />
  )
}

function mergeValues(a, b) {
  const seen = new Set()
  return [...a, ...b].filter((v) => (seen.has(v.name) ? false : seen.add(v.name)))
}

export function FlowDesignerPage({ factory, flows, flowKey, urlKey, className, style }) {
  const [flow, setFlow] = useState(null)
  const [screens, setScreens] = useState(null)
  const [error, setError] = useState(null)
  useEffect(() => {
    let gone = false
    setFlow(null); setError(null)
    Promise.all([flows.loadFlow(flowKey), loadScreens(factory)]).then(([f, list]) => {
      if (gone) return
      setFlow(f)
      setScreens(list.filter((s) => s.fields && s.fields.length).map((s) => ({ id: s.key, name: s.name })))
    }, (e) => { if (!gone) setError(e.message || `Could not open "${flowKey}"`) })
    return () => { gone = true }
  }, [factory, flows, flowKey])

  if (error) return <div className="xeplr-factory-invalid" role="alert">{error}</div>
  if (!flow || !screens) return <div className="xeplr-factory-hint">Opening the flow…</div>
  return (
    <FlowDesigner
      flow={flow}
      screens={screens}
      loadScreen={factory.loadScreen}
      onSave={flows.saveFlow}
      onPublish={flows.publishFlow}
      listFunctions={factory.listFunctions}
      loadDraft={factory.loadDraft}
      saveDraft={factory.saveDraft}
      publishScreen={factory.publish}
      builderProps={factory.builderProps}
      urlKey={urlKey}
      className={className}
      style={style}
    />
  )
}
