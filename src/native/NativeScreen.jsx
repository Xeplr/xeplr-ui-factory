// A SAVED SCREEN, RUNNING ON A PHONE — the same document the web draws, with
// React Native components. The controller is the web's own
// (useFactoryScreen), so a screen's rules, its checks, its lists, buttons,
// comments and details behave exactly as they do in a browser.
//
// A phone has no room for the designed positions: every control comes one
// under another in READING ORDER (top to bottom, left to right across a row) —
// what the web does below 640px. Tabs open any step with a tap; a screen with
// fields ends with Cancel / Save. A list's Edit / New, a task opened from its
// card, a comment turned into a task, open in a full-screen sheet: the same
// component, one level down.
//
// Props are FactoryScreen's (@xeplr/ui-factory's createFactoryApi(...).screenProps,
// record, onOpenRecord, onDone, onButtonDone, reloadKey, params), plus:
//   host  { pickFile, pickDate, scanCode, baseUrl } — what only the app can do (inputs.jsx)
//   menu, onNavigate  the app's places for a tiles control (tiles.js), and going to one
//   header  an element drawn above the screen, inside its scroll (a page title)
//   scroll  false when the app scrolls the screen itself
//   readOnly  for someone who may only look — as the web's FactoryScreen: values as
//           words, no Save, panels of buttons, + New or row functions; passed on
//           to the sheets it opens
import { useRef, useState } from 'react'
import { Alert, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native'
import { useFactoryScreen } from '../useFactoryScreen.js'
import { readingOrder, inputNodes } from '../document.js'
import { CHOICE_TYPES, isTabs } from '../controls.js'
import { NativeInput, Label, readableWhen } from './inputs.jsx'
import { displayValue, readEmpty } from '../values.js'
import NativeList from './NativeList.jsx'
import NativeButtons from './NativeButtons.jsx'
import NativeDetails from './NativeDetails.jsx'
import NativeFeed from './NativeFeed.jsx'
import NativeTiles from './NativeTiles.jsx'
import NativeTable from './NativeTable.jsx'
import { Btn, Sheet, GAP } from './parts.jsx'
import { useNativeTheme } from './theme.js'

const STATUS = { saving: 'Saving…', saved: 'Saved', incomplete: 'Fill in the required fields', invalid: 'Fix the fields marked in red' }

/** Ask before dropping unsaved changes — React Native has no window.confirm. */
function askDiscard(ctrl, then) {
  if (!ctrl.dirty) { then(); return }
  Alert.alert('Discard your changes?', 'What you changed here is not saved.', [
    { text: 'Keep editing', style: 'cancel' },
    { text: 'Discard', style: 'destructive', onPress: then }
  ])
}

export function NativeScreen(props) {
  const ctrl = useFactoryScreen(props)
  return <NativeScreenView ctrl={ctrl} props={props} />
}

/** The view alone, for a controller made elsewhere (a journey's — NativeFlowRunner). */
export function NativeScreenView({ ctrl, props }) {
  const t = useNativeTheme()
  const host = props.host || null
  const doc = ctrl.document
  const popupDirty = useRef(false)

  if (ctrl.documentErrors.length) {
    return (
      <View style={{ padding: 16 }} accessibilityRole="alert">
        <Text style={{ color: t.danger, fontWeight: '700', marginBottom: 6 }}>This screen cannot be shown — its definition has problems:</Text>
        {ctrl.documentErrors.map((e, i) => <Text key={i} style={{ color: t.danger }}>{e.path || '(screen)'} {e.message}</Text>)}
      </View>
    )
  }

  const visible = readingOrder(ctrl.visibleNodes && ctrl.visibleNodes.length ? ctrl.visibleNodes : doc.nodes)
  const hasFields = inputNodes(doc).length > 0
  const readOnly = Boolean(ctrl.readOnly)
  const footer = !ctrl.embedded && !readOnly && (hasFields || ctrl.doneLabel)
  // Buttons placed beside Save (`place: 'footer'`) are drawn with it.
  const inFooter = (n) => footer && n.type === 'buttons' && n.props && n.props.place === 'footer'
  const shown = visible.filter((n) => !inFooter(n) && !(readOnly && (n.type === 'buttons' || readEmpty(n, n.props && n.props.name ? ctrl.values[n.props.name] : undefined))))
  const footerPanels = visible.filter(inFooter)
  const saving = ctrl.status === 'saving'

  const body = (
    <>
      {props.header || null}
      {shown.map((node) => <Control key={node.id} node={node} ctrl={ctrl} host={host} props={props} />)}
      {footer ? (
        <View style={{ marginTop: GAP }}>
          {ctrl.status === 'error' ? <Text style={{ color: t.danger, marginBottom: 8 }} accessibilityRole="alert">Not saved — {ctrl.saveError}</Text>
            : STATUS[ctrl.status] && doc.source ? <Text style={{ color: t.muted, marginBottom: 8 }} accessibilityLiveRegion="polite">{STATUS[ctrl.status]}</Text> : null}
          {footerPanels.map((n) => <NativeButtons key={n.id} node={n} panel={ctrl.buttonsFor ? ctrl.buttonsFor(n) : null} host={host} />)}
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
            {ctrl.done && !ctrl.doneLabel ? <Btn label="Cancel" disabled={saving} onPress={() => askDiscard(ctrl, () => ctrl.done())} /> : null}
            {ctrl.doneButtons
              // A journey step with its own ways on (Approve / Send back): each saves, then says which.
              ? <NativeStepButtons ctrl={ctrl} busy={saving || ctrl.sending} />
              : ctrl.doneLabel
              ? <Btn label={ctrl.doneLabel} variant="primary" busy={saving || ctrl.sending} onPress={() => ctrl.flush().then((r) => { if (r && r.ok) ctrl.done(r) })} />
              : <Btn label="Save" variant="primary" busy={saving} onPress={() => ctrl.save().then((r) => { if (r && r.ok && ctrl.done) ctrl.done() })} />}
          </View>
        </View>
      ) : null}
    </>
  )

  const popup = ctrl.popup
  const closePopup = () => {
    if (!popupDirty.current) { ctrl.closeEditor(); return }
    Alert.alert('Discard your changes?', 'What you changed here is not saved.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => { popupDirty.current = false; ctrl.closeEditor() } }
    ])
  }

  return (
    <View style={{ flex: props.scroll === false ? undefined : 1, backgroundColor: t.plane }}>
      {props.scroll === false
        ? <View style={{ padding: 16 }}>{body}</View>
        : (
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled"
                      refreshControl={props.onRefresh ? <RefreshControl refreshing={Boolean(props.refreshing)} onRefresh={props.onRefresh} /> : undefined}>
            {body}
          </ScrollView>
        )}
      {popup ? (
        // A list's row opened beside it on the web (openIn 'side') is, on a
        // phone, the full screen with its × — what this sheet already is.
        <Sheet visible title={popup.document ? [popup.document.name, popup.label].filter(Boolean).join(' · ') : popup.error ? 'Could not open' : 'Loading…'} onClose={closePopup}>
          {popup.error ? <Text style={{ color: t.danger }}>{popup.error}</Text> : null}
          {popup.loading ? <Text style={{ color: t.muted }}>Loading…</Text> : null}
          {popup.document ? (
            <NativeScreen
              key={`${popup.screenId}:${popup.record ? popup.record[ctrl.recordKey] : 'new'}`}
              {...popupProps(props)}
              document={popup.document}
              record={popup.record}
              params={popup.params || undefined}
              onSave={ctrl.popupSave}
              onButtonDone={ctrl.popupPressed}
              onDone={() => { popupDirty.current = false; ctrl.closeEditor() }}
              onDirtyChange={(d) => { popupDirty.current = d }}
              scroll={false}
              host={host}
            />
          ) : null}
        </Sheet>
      ) : null}
      {ctrl.adding ? (
        // "＋ New" that the app draws (`creators`): its own sheet; once saved, picked.
        <Sheet visible title={(props.creators && props.creators[ctrl.adding.item.creator] && props.creators[ctrl.adding.item.creator].title) || ctrl.adding.item.label.replace(/^＋\s*/, '')} onClose={ctrl.cancelAdd}>
          {props.creators && props.creators[ctrl.adding.item.creator]
            ? props.creators[ctrl.adding.item.creator].render({ params: ctrl.adding.item.params || {}, done: ctrl.finishAdd, cancel: ctrl.cancelAdd })
            : <Text style={{ color: t.danger }}>This app does not offer “{ctrl.adding.item.creator}” here.</Text>}
        </Sheet>
      ) : null}
    </View>
  )
}

/** What the popup's screen is given: the host's API, never its own record, page or URL. */
function popupProps(props) {
  const keep = ['recordKey', 'fetchOptions', 'fetchRecord', 'fetchRecords', 'onDelete', 'uploadFile', 'fileUrl', 'readFile', 'pressButton', 'uploadButtonFile',
    'buttonOptions', 'fetchRows', 'suggest', 'fetchRowDetails', 'fetchFeed', 'fetchDetails', 'screens', 'loadScreen', 'controls', 'hooks', 'creators', 'readOnly']
  return Object.fromEntries(keep.filter((k) => props[k] !== undefined).map((k) => [k, props[k]]))
}

/**
 * A table's records as a list's cards show them — what the web's table shows:
 * a dropdown's name, Yes / No, a date and time readable. The record itself
 * rides along (__record), so a tap opens exactly what was saved.
 */
function tableRows(node, rows, ctrl) {
  const byField = Object.fromEntries((ctrl.fieldsFor ? ctrl.fieldsFor(node) : []).map((n) => [n.props.name, n]))
  const columns = Array.isArray(node.props && node.props.columns) ? node.props.columns : []
  return (rows || []).map((rec) => {
    const shown = { id: rec.id, __record: rec }
    columns.forEach((c) => {
      const f = byField[c.field]
      const v = rec[c.field]
      shown[c.field] = f && (f.type === 'datetime' || f.type === 'date')
        ? readableWhen(v, f.type === 'datetime')
        : displayValue(f, v, f && (f.type === 'dropdown' || f.type === 'radio' || f.type === 'multiselect') ? ctrl.optionsFor(f).items : undefined)
    })
    return shown
  })
}

/** One control of the screen, as a phone draws it. */
function Control({ node, ctrl, host, props }) {
  const t = useNativeTheme()
  switch (node.type) {
    case 'label':
      return <Label node={node} />
    case 'list': {
      const list = ctrl.listFor(node)
      return <NativeList node={node} list={node.props && node.props.rowsFrom ? list : { ...list, rows: tableRows(node, list.rows, ctrl) }} query={ctrl.listQuery} host={host}
                         rowPanel={ctrl.rowButtonsFor && !ctrl.readOnly ? (row) => ctrl.rowButtonsFor(node, row) : null}
                         onOpen={(rec, where) => ctrl.openEditor(node, rec && rec.__record ? rec.__record : rec, where)}
                         onNew={ctrl.readOnly ? null : () => ctrl.openEditor(node, null)} />
    }
    case 'buttons':
      return <NativeButtons node={node} panel={ctrl.buttonsFor ? ctrl.buttonsFor(node) : null} host={host} />
    case 'details':
      return <NativeDetails node={node} details={ctrl.detailsFor ? { ...ctrl.detailsFor(node), rowPanel: ctrl.detailsButtonsFor && node.props && Array.isArray(node.props.rowButtons) && node.props.rowButtons.length ? ctrl.detailsButtonsFor(node) : null } : null} host={host} />
    case 'recorder':
      // Recording needs a computer: one screen and full screen cannot be checked on a phone.
      return <Text style={{ color: t.ink, marginBottom: GAP }}>{(node.props && node.props.title ? node.props.title + ' — ' : '') + 'this needs a computer with a camera. Open the same link in Google Chrome or Microsoft Edge on a computer.'}</Text>
    case 'tiles':
      return <NativeTiles node={node} tiles={ctrl.tilesFor ? ctrl.tilesFor(node) : null} />
    case 'feed':
      return <NativeFeed node={node} feed={ctrl.feedFor ? { ...ctrl.feedFor(node), readFile: ctrl.readFile, entryPanel: ctrl.entryButtonsFor ? (entry) => ctrl.entryButtonsFor(node, entry) : null } : null} host={host} />
    case 'stepper':
      return <Steps node={node} ctrl={ctrl} />
    case 'table':
      return <NativeTable node={node} rows={ctrl.rowsFor ? ctrl.rowsFor(node) : []}
                          value={node.props && node.props.name ? ctrl.values[node.props.name] : undefined}
                          error={node.props && node.props.name ? ctrl.errors[node.props.name] : undefined}
                          onChange={(rows) => ctrl.setValue(node, rows)} />
    case 'subform': {
      // A form inside this one, saving into its own table — the same screen
      // again, handed to this one's controller (registerSubform), so this
      // screen's Save checks and saves it too, as on the web.
      const sub = ctrl.subformFor(node)
      const title = node.props && node.props.title
      if (sub.error) return <Text style={{ color: t.danger, marginBottom: GAP }}>{sub.error}</Text>
      if (sub.loading || !sub.document) return <Text style={{ color: t.muted, marginBottom: GAP }}>Loading…</Text>
      return (
        <View style={{ marginBottom: GAP, borderRadius: 12, borderWidth: 1, borderColor: t.border, overflow: 'hidden' }}>
          {title ? <Text style={{ color: t.ink, fontWeight: '700', fontSize: 16, paddingHorizontal: 16, paddingTop: 14 }}>{title}</Text> : null}
          <NativeScreen
            key={`${node.id}:${sub.document.id}`}
            {...popupProps(props)}
            onSave={props.onSave}
            document={sub.document}
            record={sub.record || undefined}
            link={node.props.belongsTo}
            onReady={(api) => ctrl.registerSubform(node.id, api)}
            onDirtyChange={(d) => ctrl.subformDirty(node.id, d)}
            scroll={false}
            host={host}
          />
        </View>
      )
    }
    default:
      return (
        <NativeInput
          node={node}
          value={node.props && node.props.name ? ctrl.values[node.props.name] : undefined}
          error={node.props && node.props.name ? ctrl.errors[node.props.name] : undefined}
          options={CHOICE_TYPES.includes(node.type) ? (ctrl.choicesFor || ctrl.optionsFor)(node) : undefined}
          upload={node.type === 'file' ? (file) => ctrl.upload(file, node) : undefined}
          readFile={node.type === 'file' ? ctrl.readFile : undefined}
          suggest={node.type === 'autocomplete' && ctrl.suggestFor ? ctrl.suggestFor(node) : undefined}
          onPick={node.type === 'autocomplete' && ctrl.pickSuggestion ? (s) => ctrl.pickSuggestion(node, s) : undefined}
          addNew={(node.type === 'dropdown' || node.type === 'autocomplete') && ctrl.addNewFor ? { items: ctrl.addNewFor(node), onAdd: (item) => ctrl.startAdd(node, item) } : undefined}
          onChange={(raw) => ctrl.setValue(node, raw)}
          onBlur={() => ctrl.touch(node)}
          host={host}
          readOnly={ctrl.readOnly}
        />
      )
  }
}

/**
 * A stepper: tabs (any one, with a tap) or steps (Back / Next, a step's
 * required fields filled first). Where it is is the controller's.
 */
function Steps({ node, ctrl }) {
  const t = useNativeTheme()
  const steps = (node.props && node.props.steps) || []
  const at = ctrl.steps.active(node.id)
  if (isTabs(node)) {
    return (
      <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: t.border, marginBottom: GAP }} accessibilityRole="tablist">
        {steps.map((s, i) => (
          <Btn key={s.key || i} label={s.label} variant="plain" small onPress={() => ctrl.steps.go(node.id, i, 'jump')}
               disabled={ctrl.steps.isDisabled(node.id, i)}
               style={{ borderRadius: 0, borderBottomWidth: 2, borderBottomColor: i === at ? t.accent : 'transparent', marginBottom: -1 }} />
        ))}
      </View>
    )
  }
  const unfinished = ctrl.steps.fieldsOn(node.id, at).filter((n) => ctrl.allErrors[n.props.name])
  const back = ctrl.steps.nextOpen(node.id, 'back')
  const forward = ctrl.steps.nextOpen(node.id, 'next')
  return (
    <View style={{ marginBottom: GAP }}>
      <Text style={{ color: t.muted, marginBottom: 6 }}>Step {at + 1} of {steps.length}{steps[at] && steps[at].label ? ` — ${steps[at].label}` : ''}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {back !== null && back !== undefined ? <Btn label="Back" small onPress={() => ctrl.steps.go(node.id, back, 'back')} /> : null}
        {forward !== null && forward !== undefined ? <Btn label="Next" small variant="primary" onPress={() => {
          if (unfinished.length) { unfinished.forEach((n) => ctrl.touch(n)); return }
          ctrl.steps.go(node.id, forward, 'next')
        }} /> : null}
      </View>
    </View>
  )
}

/**
 * A journey step's own buttons (Approve / Send back). One that asks for a
 * note opens a note box first; a required note keeps its button off until
 * something is typed — the web's StepButtons, on a phone.
 */
export function NativeStepButtons({ ctrl, busy }) {
  const t = useNativeTheme()
  const [asking, setAsking] = useState(null)
  const [typed, setTyped] = useState('')
  const go = (b, note) => ctrl.flush().then((r) => { if (r && r.ok) ctrl.done(r, b.key, note || undefined) })
  if (asking) {
    const required = asking.note === 'required'
    const note = typed.trim()
    const label = required ? 'Say why (needed for ' + asking.label + ')' : 'Note (optional)'
    return (
      <View style={{ flex: 1, gap: 8 }}>
        <Text style={{ color: t.ink, fontWeight: '600' }}>{label}</Text>
        <TextInput value={typed} onChangeText={setTyped} multiline maxLength={2000} editable={!busy} accessibilityLabel={label}
          style={{ minHeight: 88, borderWidth: 1, borderColor: t.border, borderRadius: 8, padding: 10, fontSize: 16, color: t.ink, textAlignVertical: 'top' }} />
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
          <Btn label="Cancel" disabled={busy} onPress={() => { setAsking(null); setTyped('') }} />
          <Btn label={asking.label} variant={asking.tone === 'danger' ? 'danger' : 'primary'} busy={busy} disabled={required && !note} onPress={() => go(asking, note)} />
        </View>
      </View>
    )
  }
  // A tone (flow.js FLOW_BUTTON_TONES) says how it looks; none is by place, the first the main one.
  return ctrl.doneButtons.map((b, i) => <Btn key={b.key} label={b.label} variant={STEP_TONE_VARIANT[b.tone] || (i === 0 ? 'primary' : undefined)} busy={busy}
    onPress={() => (b.note ? setAsking(b) : go(b))} />)
}

const STEP_TONE_VARIANT = { primary: 'primary', neutral: 'secondary', danger: 'danger' }
