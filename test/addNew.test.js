// "＋ NEW…" IN A CHOICE (addNew.js) and BUTTONS BESIDE SAVE (place: 'footer').
// What a screen may say, and that a new one made in the popup — by a screen or
// by something the app draws — is picked in its box. The hook is rendered for
// real with react-test-renderer. What the browser draws (the "＋ New" rows,
// the popup, buttons beside Save) is not checked here.
//
// Plain script: prints its checks, exits non-zero on failure. No framework.
import { createElement } from 'react'
import { create, act } from 'react-test-renderer'
import { validateDocument, createScreen, addControl, setNodeProperty, addNewItems, addParamsOf, madeValue, suggestionFor } from '../src/model.js'
import { useFactoryScreen } from '../src/useFactoryScreen.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }
const errs = (doc) => validateDocument(doc).errors.map((e) => `${e.path}: ${e.message}`)

// A notification line: which design (a table), where it goes (suggested).
function line({ design = {}, post = {}, footer } = {}) {
  let doc = createScreen({ id: 'line_edit', name: 'Line', source: 'lines' })
  const put = (type, props) => {
    const a = addControl(doc, type)
    doc = a.document
    Object.entries(props).forEach(([k, v]) => { doc = setNodeProperty(doc, a.node.id, `props.${k}`, v) })
    return a.node.id
  }
  put('dropdown', { name: 'designId', label: 'Design', required: true, data: { source: 'table', table: 'designs' }, ...design })
  put('autocomplete', { name: 'channel', label: 'Post to', required: true, suggestFrom: 'channels', minChars: 1, ...post })
  put('text', { name: 'channelId', label: 'Channel id' })
  if (footer !== undefined) put('buttons', { buttons: [{ id: 'renew', label: 'New secret', action: 'newSecret' }], ...(footer ? { place: footer } : {}) })
  return doc
}
const at = (doc, name) => doc.nodes.find((n) => n.props && n.props.name === name)

console.log('what a screen may say')
{
  check('a screen to open: valid', errs(line({ design: { addNew: 'design_edit' } })).length === 0, errs(line({ design: { addNew: 'design_edit' } })).join('; '))
  const ways = [{ label: '＋ New text design', creator: 'textDesign' }, { label: '＋ New Slack design', creator: 'slackDesign', params: { kind: 'slack' } }]
  check('ways the app draws: valid', errs(line({ design: { addNew: ways } })).length === 0, errs(line({ design: { addNew: ways } })).join('; '))
  check('on an autocomplete: valid', errs(line({ post: { addNew: [{ label: '＋ New webhook', creator: 'webhook' }] } })).length === 0)
  check('on a fixed list: refused', errs(line({ design: { data: { source: 'static', options: [{ id: 'a', name: 'A' }] }, addNew: 'design_edit' } })).some((e) => /for options from a table/.test(e)))
  const fed = { data: { source: 'function', function: 'actionChoices' } }
  check('on options from a server function: valid, with the option the new one is', errs(line({ design: { ...fed, addNew: [{ screen: 'action_edit', value: 'saved:{id}' }] } })).length === 0, errs(line({ design: { ...fed, addNew: [{ screen: 'action_edit', value: 'saved:{id}' }] } })).join('; '))
  check('a value with no field in braces: refused', errs(line({ design: { ...fed, addNew: [{ screen: 'action_edit', value: 'saved' }] } })).some((e) => /value: must be the option/.test(e)))
  check('a value on a creator: refused', errs(line({ design: { ...fed, addNew: [{ creator: 'x', value: '{id}' }] } })).some((e) => /value: is for a screen/.test(e)))
  check('the option a saved record is: its fields put in', madeValue({ type: 'dropdown' }, { id: 12, name: 'Save' }, { value: 'saved:{id}' }).id === 'saved:12' && madeValue({ type: 'dropdown' }, { name: 'Save' }, { value: 'saved:{id}' }) === null && madeValue({ type: 'dropdown' }, { id: 7 }, { value: null }).id === 7)
  check('both a screen and a creator: refused', errs(line({ design: { addNew: [{ screen: 'a', creator: 'b' }] } })).some((e) => /needs one of "screen"/.test(e)))
  check('neither: refused', errs(line({ design: { addNew: [{ label: 'x' }] } })).some((e) => /needs one of "screen"/.test(e)))
  check('a key it does not use: refused', errs(line({ design: { addNew: [{ screen: 'a', code: 'x' }] } })).some((e) => /remove: code/.test(e)))
  check('a creator that is code, not a name: refused', errs(line({ design: { addNew: [{ creator: 'x => 1' }] } })).some((e) => /creator: must be the name/.test(e)))
  check('a params value that is not plain: refused', errs(line({ design: { addNew: [{ creator: 'a', params: { x: { y: 1 } } }] } })).some((e) => /must be a plain value/.test(e)))
  check('on chips (several): refused', errs(line({ post: { multiple: true, addNew: 'x' } })).some((e) => /for one value/.test(e)))
  check('buttons beside Save: valid', errs(line({ footer: 'footer' })).length === 0, errs(line({ footer: 'footer' })).join('; '))
  check('a place that is not the footer: refused', errs(line({ footer: 'top' })).some((e) => /place: must be "footer"/.test(e)))
  check('{values.x} in params: the field\'s value, empty when it has none; plain values kept', JSON.stringify(addParamsOf({ a: '{values.n}', b: ' {values.none} ', c: 'x', d: 3 }, { n: 'n1' })) === JSON.stringify({ a: 'n1', b: null, c: 'x', d: 3 }) && addParamsOf(null, {}) === null)
  check('a screen key gives one way, named by the screen', JSON.stringify(addNewItems({ addNew: 'design_edit' }, () => 'Design')) === JSON.stringify([{ key: 'add:0', label: '＋ New design', screen: 'design_edit', creator: null, params: null, value: null }]))
  check('what a creator hands back, for each box', madeValue({ type: 'dropdown' }, { id: 7, name: 'A' }).id === 7 && madeValue({ type: 'autocomplete' }, 'Ops').value === 'Ops' && madeValue({ type: 'dropdown' }, {}) === null)
  check('the suggestion that is the new one: by value, else by label', suggestionFor({ value: 'c9' }, [{ value: 'c1' }, { value: 'C9' }]).value === 'C9' && suggestionFor({ value: 'x', label: 'Ops hook' }, [{ value: 'h1', label: 'ops hook' }]).value === 'h1')
}

function Probe({ props, out }) { out.current = useFactoryScreen(props); return null }
async function mount(props) {
  const out = { current: null }
  let r
  await act(async () => { r = create(createElement(Probe, { props, out })) })
  return { out, unmount: async () => act(async () => { r.unmount() }) }
}

console.log('\na new one made in a screen is picked')
{
  const rows = [{ id: 'd1', name: 'Shipment' }]
  let asked = 0
  const fetchOptions = async () => { asked += 1; return rows.slice() }
  const saves = []
  const designScreen = (() => {
    let d = createScreen({ id: 'design_edit', name: 'Design', source: 'designs' })
    const a = addControl(d, 'text'); d = setNodeProperty(a.document, a.node.id, 'props.name', 'name')
    return d
  })()
  const onSave = async (values, meta) => { saves.push(meta.screen); rows.push({ id: 'd2', name: values.name || 'New' }); return { id: 'd2', ...values } }
  const doc = line({ design: { addNew: 'design_edit' } })
  const m = await mount({ document: doc, fetchOptions, onSave, screens: { design_edit: designScreen } })
  const c = () => m.out.current
  const box = at(doc, 'designId')
  const items = c().addNewFor(box)
  check('the box offers it, named by its screen', items.length === 1 && items[0].label === '＋ New design', JSON.stringify(items))
  await act(async () => { await c().startAdd(box, items[0]) })
  check('the screen opens in the popup, for a new one', c().popup && c().popup.screenId === 'design_edit' && c().popup.record === null && c().popup.adding === box.id)
  const before = asked
  await act(async () => { await c().popupSave({ name: 'Dropouts' }, { id: null, screen: 'design_edit' }) })
  check('its Save goes to the host', saves.join() === 'design_edit')
  check('the new one is picked in the box', c().values.designId === 'd2', String(c().values.designId))
  check('the options are read again, with it', asked > before && c().optionsFor(box).items.some((o) => o.id === 'd2'))
  await m.unmount()
}

console.log('\na new one in a dropdown fed by a server function is picked as its option')
{
  const rows = [{ id: 'saved:1', name: 'Save shipments' }, { id: 'courierUpdate', name: 'Courier update' }]
  let asked = 0
  const fetchFieldOptions = async ({ signal }) => { asked += 1; return signal ? rows.slice() : [] }
  const actionScreen = (() => {
    let d = createScreen({ id: 'action_edit', name: 'Action', source: 'call_actions' })
    const a = addControl(d, 'text'); d = setNodeProperty(a.document, a.node.id, 'props.name', 'name')
    return d
  })()
  const onSave = async (values) => { rows.push({ id: 'saved:12', name: values.name }); return { id: 12, ...values } }
  const doc = line({ design: { name: 'actionName', data: { source: 'function', function: 'actionChoices' }, addNew: [{ label: '＋ New action', screen: 'action_edit', value: 'saved:{id}', params: { notificationId: '{values.channelId}', kind: 'database' } }] } })
  const m = await mount({ document: doc, fetchOptions: async () => [], fetchFieldOptions, onSave, screens: { action_edit: actionScreen } })
  const c = () => m.out.current
  const box = at(doc, 'actionName')
  const items = c().addNewFor(box)
  check('the box offers it', items.length === 1 && items[0].label === '＋ New action' && items[0].value === 'saved:{id}', JSON.stringify(items))
  check('the options are listed straight away', c().optionsFor(box).items.length === 2, JSON.stringify(c().optionsFor(box)))
  await act(async () => { c().setValue(at(doc, 'channelId'), 'n7') })
  await act(async () => { await c().startAdd(box, items[0]) })
  check('its params: {values.x} is that field\'s value on the form now; others as written', c().popup && c().popup.params.notificationId === 'n7' && c().popup.params.kind === 'database', JSON.stringify(c().popup && c().popup.params))
  const before = asked
  await act(async () => { await c().popupSave({ name: 'Save orders' }, { id: null, screen: 'action_edit' }) })
  check('the new one is picked as ITS option, not the bare row id', c().values.actionName === 'saved:12', String(c().values.actionName))
  check('the options are read again, with it', asked > before && c().optionsFor(box).items.some((o) => o.id === 'saved:12'))
  await m.unmount()
}

console.log('\na new one the app draws is picked')
{
  const fetchOptions = async () => [{ id: 'd1', name: 'Shipment' }]
  const suggested = []
  const suggest = async ({ q, signal }) => {
    suggested.push({ q, signal: Boolean(signal) })
    return [{ value: '#general', label: '#general', fill: { channelId: 'C1' } }, { value: 'Ops hook', label: 'Ops hook', fill: { channelId: 'hook:h9' } }]
  }
  const ways = [{ label: '＋ New webhook', creator: 'webhook', params: { postsWith: 'webhook' } }, { label: '＋ New bot', creator: 'bot' }]
  const doc = line({ post: { addNew: ways } })
  const box = at(doc, 'channel')
  const none = await mount({ document: doc, fetchOptions, suggest })
  check('without the app\'s creators, nothing is offered', none.out.current.addNewFor(box).length === 0)
  await none.unmount()
  const creators = { webhook: { render: () => null } }
  const m = await mount({ document: doc, fetchOptions, suggest, creators })
  const c = () => m.out.current
  const items = c().addNewFor(box)
  check('only what the app gives is offered', items.length === 1 && items[0].creator === 'webhook')
  await act(async () => { c().startAdd(box, items[0]) })
  check('it opens, with its params', c().adding && c().adding.node.id === box.id && c().adding.item.params.postsWith === 'webhook')
  await act(async () => { c().cancelAdd() })
  check('Cancel closes it, nothing picked', c().adding === null && !c().values.channel)
  await act(async () => { c().startAdd(box, items[0]) })
  await act(async () => { await c().finishAdd({ value: 'Ops hook' }) })
  check('Saved: closed, and picked as its suggestion — the fields it fills too', c().adding === null && c().values.channel === 'Ops hook' && c().values.channelId === 'hook:h9', JSON.stringify(c().values))
  check('…asked with a stop signal', suggested.length === 1 && suggested[0].signal)
  await m.unmount()
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length ? 1 : 0)
