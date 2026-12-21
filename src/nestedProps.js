// What a form opened inside another one — a popup, the side panel, a subform —
// is given by the screen around it: the host's ways of reading and writing,
// never that screen's own record, page or URL. One list for the web and the
// phone, so a new reader in createFactoryApi().screenProps reaches every
// nested form (test/nestedProps.test.js). onSave is not here: a popup saves
// through its opener (popupSave), a subform through the page's onSave.
export const NESTED_PROPS = [
  'recordKey', 'readOnly',
  'loadScreen', 'fetchRecords', 'fetchRecord', 'onDelete', 'fetchOptions', 'fetchFieldOptions',
  'uploadFile', 'fileUrl', 'readFile', 'uploadLink',
  'fetchRows', 'fetchDownload', 'fetchRowDetails', 'fetchFeed', 'fetchDetails', 'suggest',
  'pressButton', 'uploadButtonFile', 'buttonOptions',
  'screens', 'controls', 'hooks', 'creators'
]

/** The props of `props` a nested form inherits (only those given). */
export function nestedProps (props) {
  const out = {}
  NESTED_PROPS.forEach((k) => { if (props && props[k] !== undefined) out[k] = props[k] })
  return out
}
