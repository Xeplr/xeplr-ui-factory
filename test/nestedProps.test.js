// A form opened inside another one (popup, side panel, subform) is given every
// reader and writer the host's API offers — a function-fed dropdown in a
// popup once got none ("No fetchFieldOptions was provided…"). Checked against
// what createFactoryApi really hands a page, so a new reader can't be missed.
import { createFactoryApi } from '../src/remote.js'
import { NESTED_PROPS, nestedProps } from '../src/nestedProps.js'
import { readFileSync } from 'node:fs'

let failed = 0
function check (label, ok, detail) {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (ok || !detail ? '' : ' — ' + detail))
  if (!ok) failed++
}

var api = createFactoryApi({ fetch: async () => ({}), fetchFile: async () => ({}) })
var notPassed = ['onSave'] // a popup saves through its opener, a subform through the page
var missing = Object.keys(api.screenProps).filter((k) => !notPassed.includes(k) && !NESTED_PROPS.includes(k))
check('every reader and writer of screenProps reaches a nested form', missing.length === 0, missing.join(', '))
check('fetchFieldOptions in particular', NESTED_PROPS.includes('fetchFieldOptions'))

var given = nestedProps({ ...api.screenProps, document: { id: 'x' }, record: { id: 1 }, params: { a: 1 }, onDone: () => {}, fetchRows: undefined })
check('the opener\'s own document, record, params and onDone are not passed', !('document' in given) && !('record' in given) && !('params' in given) && !('onDone' in given))
check('a reader the host did not give is left out, not passed as undefined', !('fetchRows' in given))
check('onSave is not passed on', !('onSave' in given))

// The web popup, the web subform and the phone popup/subform all use it.
var web = readFileSync(new URL('../src/pages.jsx', import.meta.url), 'utf8')
var phone = readFileSync(new URL('../src/native/NativeScreen.jsx', import.meta.url), 'utf8')
check('web: popup and subform both spread nestedProps', (web.match(/\{\.\.\.nestedProps\(props\)\}/g) || []).length === 2)
check('phone: popupProps is nestedProps', /function popupProps\(props\) \{\s*return nestedProps\(props\)/.test(phone))

if (failed) { console.error(failed + ' failed'); process.exit(1) }
console.log('all passed')
