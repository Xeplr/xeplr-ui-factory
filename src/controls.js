// THE CONTROLS a screen is made of — one entry per type, and nothing about any
// control lives anywhere else. The palette lists these, the property panel is
// generated from `properties`, the document checker reads `props`, `validation`
// and `styles`, and the form schema reads `valueType`. Adding a control is
// adding an entry.
//
// Pure data: no React. The renderers are in designs/ControlView.jsx, keyed by
// the same `type`, so this file also runs in node — the CLI and the tests read
// it, and so can Claude when it writes a screen.
//
// Sizes are FRACTIONS: `w` of the screen's width, `h` of one page's height
// (width × the screen's aspect). See document.js.

/** A dropdown binds `id` and shows `name` — always. */
import { DATE_PRESETS } from './listRange.js'

export const OPTION_ID = 'id'
export const OPTION_LABEL = 'name'

// ── styles ───────────────────────────────────────────────────────────────
// Every look a control can have is a key under `props.style`, described once
// here: its editor, and the values it accepts. Sizes are PIXELS at the screen's
// design width; a screen shown narrower shrinks them in proportion, and never
// enlarges them.

export const FONT_FAMILIES = [
  { value: 'system-ui, -apple-system, "Segoe UI", sans-serif', label: 'System' },
  { value: 'Arial, Helvetica, sans-serif', label: 'Arial' },
  { value: 'Verdana, Geneva, sans-serif', label: 'Verdana' },
  { value: 'Tahoma, Geneva, sans-serif', label: 'Tahoma' },
  { value: '"Trebuchet MS", sans-serif', label: 'Trebuchet MS' },
  { value: 'Georgia, serif', label: 'Georgia' },
  { value: '"Times New Roman", Times, serif', label: 'Times New Roman' },
  { value: '"Courier New", Courier, monospace', label: 'Courier New' },
  { value: 'ui-monospace, SFMono-Regular, Menlo, monospace', label: 'Monospace' }
]

const WEIGHTS = [
  { value: 300, label: 'Light' },
  { value: 400, label: 'Regular' },
  { value: 500, label: 'Medium' },
  { value: 600, label: 'Semibold' },
  { value: 700, label: 'Bold' },
  { value: 800, label: 'Extra bold' }
]

/**
 * key → { label, type (editor), check }. `check` is what the document checker
 * accepts; `hint` is what it says when a value is refused.
 */
export const STYLE_KEYS = {
  fontFamily: { label: 'Font', type: 'font', hint: 'a CSS font-family, e.g. "Georgia, serif"' },
  fontSize: { label: 'Font size (px)', type: 'number', min: 8, max: 96, hint: 'a number of pixels from 8 to 96' },
  fontWeight: { label: 'Weight', type: 'select', options: WEIGHTS, hint: 'one of 300, 400, 500, 600, 700, 800' },
  fontStyle: { label: 'Italic', type: 'toggleValue', on: 'italic', hint: '"normal" or "italic"' },
  textAlign: { label: 'Align', type: 'select', options: [
    { value: 'left', label: 'Left' }, { value: 'center', label: 'Centre' }, { value: 'right', label: 'Right' }
  ], hint: '"left", "center" or "right"' },
  color: { label: 'Text colour', type: 'color', hint: 'a colour as #rgb or #rrggbb' },
  background: { label: 'Background', type: 'color', hint: 'a colour as #rgb or #rrggbb, or "transparent"' },
  borderColor: { label: 'Border colour', type: 'color', hint: 'a colour as #rgb or #rrggbb, or "transparent"' },
  borderWidth: { label: 'Border width (px)', type: 'number', min: 0, max: 10, hint: 'a number of pixels from 0 to 10' },
  borderRadius: { label: 'Corner radius (px)', type: 'number', min: 0, max: 40, hint: 'a number of pixels from 0 to 40' },
  labelFontSize: { label: 'Label size (px)', type: 'number', min: 8, max: 48, hint: 'a number of pixels from 8 to 48' },
  labelFontWeight: { label: 'Label weight', type: 'select', options: WEIGHTS, hint: 'one of 300, 400, 500, 600, 700, 800' },
  labelColor: { label: 'Label colour', type: 'color', hint: 'a colour as #rgb or #rrggbb' }
}

/** The screen-wide defaults every control inherits. */
export const SCREEN_STYLE_KEYS = ['fontFamily', 'fontSize', 'color', 'background']

const INPUT_STYLES = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'textAlign', 'color', 'background', 'borderColor', 'borderWidth', 'borderRadius', 'labelFontSize', 'labelFontWeight', 'labelColor']

/** Property-panel groups for a control's styles, split the way people look for them. */
function styleGroups(keys) {
  const field = (k) => ({ path: `props.style.${k}`, label: STYLE_KEYS[k].label, type: STYLE_KEYS[k].type, options: STYLE_KEYS[k].options, on: STYLE_KEYS[k].on, min: STYLE_KEYS[k].min, max: STYLE_KEYS[k].max })
  const groups = [
    { key: 'text', title: 'Text', keys: ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'textAlign', 'color'] },
    { key: 'box', title: 'Box', keys: ['background', 'borderColor', 'borderWidth', 'borderRadius'] },
    { key: 'labelStyle', title: 'Label', keys: ['labelFontSize', 'labelFontWeight', 'labelColor'] }
  ]
  return groups
    .map((g) => ({ key: g.key, title: g.title, fields: g.keys.filter((k) => keys.includes(k)).map(field) }))
    .filter((g) => g.fields.length)
}

// ── property panel contract ──────────────────────────────────────────────
// { key, title, fields: [{ path, label, type, options?, help? }] }
// The same shape as the BI dashboard's widgetProperties.js, so the two panels
// can become one. `path` points into the node (`props.label`), and the editor
// for each `type` is in designs/PropertyPanel.jsx.

const FIELD_BASICS = (extra) => ({
  key: 'field',
  title: 'Field',
  fields: [
    { path: 'props.label', label: 'Label', type: 'text' },
    { path: 'props.name', label: 'Field name', type: 'text', help: 'The key this value is saved under — letters, digits and _' },
    ...(extra || []),
    // FILLED IN WHEN THE SCREEN OPENS, from somewhere else — the same
    // props.default, holding a binding instead of a typed value.
    { path: 'props.default', label: 'Fill in from', type: 'fillFrom',
      help: 'What this screen is called with, or — in a flow — what a screen before this one saved. Nothing is checked: a screen not on the way here leaves it empty.' },
    { path: 'props.required', label: 'Required', type: 'toggle' },
    { path: 'props.hidden', label: 'Hidden', type: 'toggle', help: 'Kept and saved, never shown — a value the server fills in (who did it, when)' }
  ]
})



const PLACEHOLDER = { path: 'props.placeholder', label: 'Placeholder', type: 'text' }
// "＋ New…" at the bottom of a choice (addNew.js): the form that adds one,
// opened in a popup; once saved, it is picked.
const ADD_NEW_FIELD = { path: 'props.addNew', label: '＋ New opens', type: 'addNew',
  help: 'A form that adds a new one without leaving this form. Once saved, it is picked. Blank → no ＋ New' }

/**
 * A multi-select keeps its chosen ids in ONE text column, joined by this. An
 * option id may therefore not contain it — the document checker refuses one
 * that does, rather than letting a value split itself in two on the way back.
 */
export const MULTI_SEPARATOR = ','

/** The controls whose value is chosen from options — static, or a table's rows. */
export const CHOICE_TYPES = ['dropdown', 'radio', 'multiselect']

/** How a group of options is laid out — one per line, or side by side. */
export const LAYOUTS = ['vertical', 'horizontal']

const LAYOUT = { path: 'props.layout', label: 'Arrangement', type: 'select', options: [
  { value: 'vertical', label: 'One per line' },
  { value: 'horizontal', label: 'Side by side' }
] }

/**
 * What a file field may accept, as EXTENSIONS. Extensions, not MIME types,
 * because that is how people describe a file ("a PDF", "a spreadsheet") and
 * how the server checks it — a browser's reported type is the sender's word
 * for it, and can be anything.
 */
export const FILE_KINDS = {
  document: { label: 'Documents', accept: '.pdf,.doc,.docx,.odt,.rtf,.txt' },
  pdf: { label: 'PDF only', accept: '.pdf' },
  spreadsheet: { label: 'Spreadsheets', accept: '.xls,.xlsx,.csv,.ods' },
  image: { label: 'Images', accept: '.png,.jpg,.jpeg,.gif,.webp,.svg' },
  any: { label: 'Any of the above', accept: '.pdf,.doc,.docx,.odt,.rtf,.txt,.xls,.xlsx,.csv,.ods,.png,.jpg,.jpeg,.gif,.webp,.svg' }
}

/** The extensions a picture can have — what a preview is drawn for, and all a camera field takes. */
export const IMAGE_EXTENSIONS = acceptList(FILE_KINDS.image.accept)

/**
 * Where a file field's files come from. `any` is the device's own choice —
 * on a phone that is Camera, Photos and Files in one menu; `camera` opens the
 * camera straight away (a photo taken now, not one from the gallery).
 */
export const FILE_SOURCES = [
  { value: 'any', label: 'Files, gallery or camera' },
  { value: 'camera', label: 'Camera only' }
]

/** Most files one field can hold. */
export const MAX_FILES = 20

/** Whether a stored path (or a file name) is a picture — by its extension, as the server checks. */
export function isImageFile(name) {
  const s = String(name || '').toLowerCase()
  const dot = s.lastIndexOf('.')
  return dot !== -1 && IMAGE_EXTENSIONS.includes(s.slice(dot))
}

/**
 * What a file picker is asked for, from a file field's props — the one place
 * that turns `accept`, `multiple` and `source` into a picker. The web reads it
 * as <input type="file"> attributes; a phone app reads the same three.
 */
export function filePicker(props) {
  const p = props || {}
  const camera = p.source === 'camera'
  return {
    accept: p.accept || '',
    multiple: Boolean(p.multiple) && !camera,
    capture: camera ? 'environment' : undefined
  }
}

/** An extension list as one string → the same list, cleaned and lower-cased. */
export function acceptList(accept) {
  return String(accept || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .map((s) => (s.startsWith('.') ? s : '.' + s))
}

/**
 * A STEP a control belongs to, on the node itself (beside x/y/w/h/z) rather
 * than in its props: it is not something the control does, it is where the
 * control is. A node with no `step` is on the screen whatever step is showing
 * — a heading, a list, the stepper itself.
 *
 *   node.step = { of: '<the stepper node's id>', index: 0 }
 */
export const STEP_LIMIT = 12
/** How a stepper is drawn: a journey with Back and Next, or a row of tabs. */
export const STEPPER_DISPLAYS = ['steps', 'tabs']
/** Is this stepper drawn as tabs? */
export function isTabs(node) {
  return Boolean(node && node.type === 'stepper' && node.props && node.props.display === 'tabs')
}

/** Largest upload a file field may take, in bytes. */
export const MAX_FILE_MB = 200

// Words that may hold {{values}}: the function (event fieldOptions) that gives
// them, offered in the box as the message designers offer theirs.
const INSERT_VALUES = { path: 'props.insertValues.function', label: 'Values to insert ({{ }})', type: 'function', event: 'fieldOptions',
  help: 'A server function giving the values these words may hold — typing {{ or "＋ Insert a value" offers them. Blank → plain words' }

export const CONTROLS = {
  text: {
    type: 'text',
    label: 'Text',
    group: 'Inputs',
    input: true,
    valueType: 'string',
    defaultSize: { w: 0.44, h: 0.08 },
    defaults: { label: 'Text' },
    // inputType: the box's keyboard and autofill — text, email, tel, url.
    props: ['name', 'label', 'preset', 'placeholder', 'required', 'default', 'validation', 'inputType', 'insertValues', 'style'],
    validation: ['minLength', 'maxLength', 'pattern', 'patternMessage'],
    styles: INPUT_STYLES,
    properties: [
      FIELD_BASICS([PLACEHOLDER, { path: 'props.default', label: 'Default value', type: 'text' }, { path: 'props.inputType', label: 'Keyboard', type: 'select', options: [
        { value: 'text', label: 'Text' }, { value: 'email', label: 'Email' }, { value: 'tel', label: 'Phone' }, { value: 'url', label: 'Web address' }
      ], help: 'What a phone shows to type with, and what autofill offers' }, INSERT_VALUES]),
      {
        key: 'validation',
        title: 'Validation',
        fields: [
          { path: 'props.validation.minLength', label: 'Min length', type: 'number' },
          { path: 'props.validation.maxLength', label: 'Max length', type: 'number' },
          { path: 'props.validation.pattern', label: 'Pattern (regex)', type: 'text' },
          { path: 'props.validation.patternMessage', label: 'Pattern message', type: 'text', help: 'Shown when the pattern does not match' }
        ]
      },
      ...styleGroups(INPUT_STYLES)
    ]
  },

  textarea: {
    type: 'textarea',
    label: 'Text area',
    group: 'Inputs',
    input: true,
    valueType: 'string',
    defaultSize: { w: 0.92, h: 0.18 },
    defaults: { label: 'Notes' },
    props: ['name', 'label', 'preset', 'placeholder', 'required', 'default', 'validation', 'insertValues', 'style'],
    validation: ['minLength', 'maxLength'],
    styles: INPUT_STYLES,
    properties: [
      FIELD_BASICS([PLACEHOLDER, { path: 'props.default', label: 'Default value', type: 'textarea' }, INSERT_VALUES]),
      {
        key: 'validation',
        title: 'Validation',
        fields: [
          { path: 'props.validation.minLength', label: 'Min length', type: 'number' },
          { path: 'props.validation.maxLength', label: 'Max length', type: 'number' }
        ]
      },
      ...styleGroups(INPUT_STYLES)
    ]
  },

  // TEXT WITH SUGGESTIONS an app function works out as the person types
  // (suggest.js): a product from the shop. Whatever is typed is saved — a
  // suggestion helps, it does not decide — and picking one can fill other
  // fields on the screen (its SKU, its picture).
  autocomplete: {
    type: 'autocomplete',
    label: 'Autocomplete',
    group: 'Inputs',
    input: true,
    valueType: 'string',
    defaultSize: { w: 0.44, h: 0.08 },
    defaults: { label: 'Search', placeholder: 'Type to search…' },
    props: ['name', 'label', 'preset', 'placeholder', 'required', 'default', 'validation', 'suggestFrom', 'minChars', 'multiple', 'quantity', 'maxTags', 'scan', 'scanMiss', 'addNew', 'style'],
    validation: ['minLength', 'maxLength'],
    styles: INPUT_STYLES,
    properties: [
      FIELD_BASICS([PLACEHOLDER]),
      {
        key: 'suggest',
        title: 'Suggestions',
        fields: [
          { path: 'props.suggestFrom', label: 'Suggestions from', type: 'function', event: 'suggest',
            help: 'A function of the app that suggests as the person types. What it fills in goes to the fields on this screen with those names.' },
          { path: 'props.minChars', label: 'Letters before asking', type: 'number', help: 'Blank → 2' },
          { path: 'props.multiple', label: 'Several (as chips)', type: 'checkbox',
            help: 'Each pick adds a chip. Chips are handed to this screen\'s events and not saved as a column — the app keeps them.' },
          { path: 'props.quantity', label: 'A quantity on each chip', type: 'checkbox', help: 'With several: how many of each' },
          { path: 'props.maxTags', label: 'Most chips', type: 'number', help: 'With several. Blank → 100' },
          { path: 'props.scan', label: 'Scan a code', type: 'checkbox', help: 'A Scan button on the phone: the suggestion with that code is picked' },
          { path: 'props.scanMiss', label: 'A code nothing has says', type: 'text', help: 'With Scan. {code} is the code — "Not a rack: scan the rack\'s label"' },
          ADD_NEW_FIELD
        ]
      },
      {
        key: 'validation',
        title: 'Validation',
        fields: [
          { path: 'props.validation.minLength', label: 'Min length', type: 'number' },
          { path: 'props.validation.maxLength', label: 'Max length', type: 'number' }
        ]
      },
      ...styleGroups(INPUT_STYLES)
    ]
  },

  number: {
    type: 'number',
    label: 'Number',
    group: 'Inputs',
    input: true,
    valueType: 'number',
    defaultSize: { w: 0.44, h: 0.08 },
    defaults: { label: 'Number' },
    props: ['name', 'label', 'preset', 'placeholder', 'required', 'default', 'validation', 'style'],
    validation: ['min', 'max', 'integer'],
    styles: INPUT_STYLES,
    properties: [
      FIELD_BASICS([PLACEHOLDER, { path: 'props.default', label: 'Default value', type: 'number' }]),
      {
        key: 'validation',
        title: 'Validation',
        fields: [
          { path: 'props.validation.min', label: 'Minimum', type: 'number' },
          { path: 'props.validation.max', label: 'Maximum', type: 'number' },
          { path: 'props.validation.integer', label: 'Whole numbers only', type: 'toggle' }
        ]
      },
      ...styleGroups(INPUT_STYLES)
    ]
  },

  /**
   * AN IDENTIFIER — the number or code this record is known by.
   *
   * A TYPE, not a flag on a text box, because everything about it follows
   * from choosing it: what the column is, who fills it in, and whether it is
   * on the form at all. Drop it on, say how it is made, and the rest is
   * decided.
   *
   *   auto    the database counts — 1, 2, 3. Nobody types it and nobody sees
   *           it while the record is new, because it does not exist yet: the
   *           database assigns it as the row is inserted. Not drawn on a live
   *           form at all.
   *   code    the server assigns CMP-7K3QF9 on the first save. Shown, because
   *           this is the one people quote to each other — and read-only,
   *           because changing it later would break every quote of it.
   *
   * The record's own 25-character key is untouched and still what everything
   * points at. This is the identifier PEOPLE use.
   */
  id: {
    type: 'id',
    label: 'Identifier',
    group: 'Inputs',
    input: true,
    valueType: 'string',
    defaultSize: { w: 0.28, h: 0.08 },
    defaults: { label: 'Reference', idKind: 'code' },
    props: ['name', 'label', 'idKind', 'codePrefix', 'style'],
    // Nothing to break: nobody types an identifier, so there is no rule it
    // could fail. Declared anyway, because every control answers the same
    // questions (see the contract in test/model.test.js).
    validation: [],
    styles: INPUT_STYLES,
    properties: [
      {
        key: 'field',
        title: 'Field',
        fields: [
          { path: 'props.label', label: 'Label', type: 'text' },
          { path: 'props.name', label: 'Field name', type: 'text', help: 'The key this value is saved under' },
          { path: 'props.idKind', label: 'How it is made', type: 'select', options: [
            { value: 'code', label: 'A code — CMP-7K3QF9' },
            { value: 'auto', label: 'A number, counted by the database — 1, 2, 3' }
          ], help: 'A counted number is never shown on the form: it exists only once the row does.' },
          { path: 'props.codePrefix', label: 'Starts with', type: 'text', help: 'CMP → CMP-7K3QF9. Codes only, and optional.' }
        ]
      },
      ...styleGroups(INPUT_STYLES)
    ]
  },

  date: {
    type: 'date',
    label: 'Date',
    group: 'Inputs',
    input: true,
    valueType: 'date',
    defaultSize: { w: 0.44, h: 0.08 },
    defaults: { label: 'Date' },
    props: ['name', 'label', 'preset', 'required', 'default', 'validation', 'style'],
    // notFuture: on or before TODAY, whenever the form is filled in (a date of
    // birth) — a fixed `max` would go stale.
    validation: ['min', 'max', 'notFuture'],
    styles: INPUT_STYLES,
    properties: [
      FIELD_BASICS([{ path: 'props.default', label: 'Default value', type: 'date' }]),
      {
        key: 'validation',
        title: 'Validation',
        fields: [
          { path: 'props.validation.min', label: 'Earliest', type: 'date' },
          { path: 'props.validation.max', label: 'Latest', type: 'date' },
          { path: 'props.validation.notFuture', label: 'Not in the future', type: 'toggle' }
        ]
      },
      ...styleGroups(INPUT_STYLES)
    ]
  },

  checkbox: {
    type: 'checkbox',
    label: 'Checkbox',
    group: 'Inputs',
    input: true,
    valueType: 'boolean',
    defaultSize: { w: 0.44, h: 0.05 },
    defaults: { label: 'Checkbox', default: false },
    // `required` on a checkbox means it must be ticked — "I accept".
    props: ['name', 'label', 'preset', 'required', 'default', 'style'],
    validation: [],
    styles: ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'color'],
    properties: [
      FIELD_BASICS([{ path: 'props.default', label: 'Ticked by default', type: 'toggle' }]),
      ...styleGroups(['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'color'])
    ]
  },

  dropdown: {
    type: 'dropdown',
    label: 'Dropdown',
    group: 'Inputs',
    input: true,
    // Whatever the source's ids are — a table's may be numbers or strings.
    valueType: null,
    defaultSize: { w: 0.44, h: 0.08 },
    defaults: { label: 'Dropdown', placeholder: 'Select…', data: { source: 'static', options: [] } },
    props: ['name', 'label', 'preset', 'placeholder', 'required', 'default', 'data', 'addNew', 'validation', 'style'],
    // maxLength: a choice fed by a function — its column's length (an existing
    // wider column is kept when a field becomes such a dropdown).
    validation: ['maxLength'],
    styles: INPUT_STYLES.filter((k) => k !== 'textAlign'),
    properties: [
      FIELD_BASICS([PLACEHOLDER]),
      {
        key: 'data',
        title: 'Options',
        fields: [
          { path: 'props.data', label: 'Options come from', type: 'dataSource' },
          ADD_NEW_FIELD
        ]
      },
      ...styleGroups(INPUT_STYLES.filter((k) => k !== 'textAlign'))
    ]
  },

  radio: {
    type: 'radio',
    label: 'Radio group',
    group: 'Inputs',
    input: true,
    // One of the options' ids — a table's may be numbers, like a dropdown.
    valueType: null,
    defaultSize: { w: 0.44, h: 0.14 },
    defaults: { label: 'Choose one', data: { source: 'static', options: [] }, layout: 'vertical' },
    props: ['name', 'label', 'preset', 'required', 'default', 'data', 'layout', 'style'],
    validation: [],
    styles: INPUT_STYLES.filter((k) => k !== 'textAlign'),
    properties: [
      FIELD_BASICS(),
      {
        key: 'data',
        title: 'Options',
        fields: [
          { path: 'props.data', label: 'Options come from', type: 'dataSource' },
          LAYOUT
        ]
      },
      ...styleGroups(INPUT_STYLES.filter((k) => k !== 'textAlign'))
    ]
  },

  multiselect: {
    type: 'multiselect',
    label: 'Multi-select',
    group: 'Inputs',
    input: true,
    // Several ids. Stored in ONE text column, joined by commas — which is why
    // an option's id may not contain one (the document checker says so).
    valueType: 'array',
    defaultSize: { w: 0.44, h: 0.18 },
    defaults: { label: 'Choose any', data: { source: 'static', options: [] }, layout: 'vertical' },
    props: ['name', 'label', 'preset', 'required', 'data', 'layout', 'validation', 'style'],
    validation: ['minItems', 'maxItems'],
    styles: INPUT_STYLES.filter((k) => k !== 'textAlign'),
    properties: [
      FIELD_BASICS(),
      {
        key: 'data',
        title: 'Options',
        fields: [
          { path: 'props.data', label: 'Options come from', type: 'dataSource' },
          LAYOUT
        ]
      },
      {
        key: 'validation',
        title: 'Validation',
        fields: [
          { path: 'props.validation.minItems', label: 'Choose at least', type: 'number' },
          { path: 'props.validation.maxItems', label: 'Choose at most', type: 'number' }
        ]
      },
      ...styleGroups(INPUT_STYLES.filter((k) => k !== 'textAlign'))
    ]
  },

  datetime: {
    type: 'datetime',
    label: 'Date & time',
    group: 'Inputs',
    input: true,
    valueType: 'date',
    defaultSize: { w: 0.44, h: 0.08 },
    defaults: { label: 'Date and time' },
    props: ['name', 'label', 'preset', 'required', 'default', 'validation', 'style'],
    validation: ['min', 'max'],
    styles: INPUT_STYLES,
    properties: [
      FIELD_BASICS([{ path: 'props.default', label: 'Default value', type: 'datetime' }]),
      {
        key: 'validation',
        title: 'Validation',
        fields: [
          { path: 'props.validation.min', label: 'Earliest', type: 'datetime' },
          { path: 'props.validation.max', label: 'Latest', type: 'datetime' }
        ]
      },
      ...styleGroups(INPUT_STYLES)
    ]
  },

  file: {
    type: 'file',
    label: 'File upload',
    group: 'Inputs',
    input: true,
    // The value is the stored file's path, as the upload answered with it —
    // or, with `multiple`, a list of them (one text column, comma separated,
    // like a multi-select: a stored path has no comma in it).
    valueType: 'string',
    defaultSize: { w: 0.44, h: 0.1 },
    defaults: { label: 'File', accept: FILE_KINDS.document.accept, maxSize: 10 },
    props: ['name', 'label', 'preset', 'required', 'accept', 'maxSize', 'multiple', 'maxFiles', 'source', 'style'],
    validation: [],
    styles: INPUT_STYLES.filter((k) => k !== 'textAlign'),
    properties: [
      FIELD_BASICS(),
      {
        key: 'file',
        title: 'File',
        fields: [
          { path: 'props.accept', label: 'Allowed types', type: 'accept', help: 'Extensions, comma separated — the server refuses anything else' },
          { path: 'props.maxSize', label: 'Largest size (MB)', type: 'number', min: 1, max: 200 },
          { path: 'props.source', label: 'Take from', type: 'select', options: FILE_SOURCES, help: 'Camera only: a photo taken now — the allowed types must be images' },
          { path: 'props.multiple', label: 'Several files', type: 'toggle' },
          { path: 'props.maxFiles', label: 'At most (files)', type: 'number', min: 1, max: MAX_FILES, help: 'With several files' }
        ]
      },
      ...styleGroups(INPUT_STYLES.filter((k) => k !== 'textAlign'))
    ]
  },

  stepper: {
    type: 'stepper',
    label: 'Stepper',
    group: 'Content',
    input: false,
    defaultSize: { w: 0.92, h: 0.09 },
    // Steps are typed as one line — "Connect, Transform, Review" — because
    // that is how someone describes them. Each becomes { key, label }.
    defaults: { steps: [{ key: 'step_1', label: 'Step 1' }, { key: 'step_2', label: 'Step 2' }], showNumbers: true },
    // display "tabs": the same steps as a row of tabs — any one opened by a
    // click, no Back / Next, and the screen's ordinary Save footer.
    props: ['steps', 'showNumbers', 'display', 'style'],
    validation: [],
    styles: ['fontFamily', 'fontSize', 'fontWeight', 'color', 'background', 'borderColor', 'borderWidth', 'borderRadius'],
    properties: [
      {
        key: 'steps',
        title: 'Steps',
        fields: [
          { path: 'props.steps', label: 'Steps', type: 'steps', help: 'One line, separated by commas. Click a step on the canvas to build it.' },
          { path: 'props.display', label: 'Shown as', type: 'select', options: [
            { value: 'steps', label: 'Steps — a journey, with Back and Next' },
            { value: 'tabs', label: 'Tabs — open any one, no Back or Next' }
          ] },
          { path: 'props.showNumbers', label: 'Number the steps', type: 'toggle', help: 'Steps only' }
        ]
      },
      ...styleGroups(['fontFamily', 'fontSize', 'fontWeight', 'color', 'background', 'borderColor', 'borderWidth', 'borderRadius'])
    ]
  },

  label: {
    type: 'label',
    label: 'Label',
    group: 'Content',
    input: false,
    defaultSize: { w: 0.92, h: 0.05 },
    defaults: { text: 'Label', variant: 'text' },
    props: ['text', 'variant', 'folds', 'folded', 'style'],
    validation: [],
    styles: ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'textAlign', 'color', 'background', 'borderColor', 'borderWidth', 'borderRadius'],
    properties: [
      {
        key: 'content',
        title: 'Content',
        fields: [
          { path: 'props.text', label: 'Text', type: 'textarea' },
          { path: 'props.variant', label: 'Preset', type: 'select', options: [
            { value: 'heading', label: 'Heading' },
            { value: 'subheading', label: 'Subheading' },
            { value: 'text', label: 'Text' }
          ], help: 'A starting size and weight — the Text settings below override it' }
        ]
      },
      ...styleGroups(['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'textAlign', 'color', 'background', 'borderColor', 'borderWidth', 'borderRadius'])
    ]
  }
}

/** What a list's rows can offer. */
export const LIST_ACTIONS = ['new', 'edit', 'delete']

/**
 * Where a list opens a row's screen (its editScreen): a popup over the list,
 * a page of the app's own (onOpenRecord), or a panel BESIDE the list — the
 * row's screen read while the list stays usable (full screen on a phone).
 */
export const LIST_OPEN_IN = ['popup', 'page', 'side']

CONTROLS.list = {
  type: 'list',
  label: 'List',
  group: 'Data',
  input: false,
  defaultSize: { w: 0.92, h: 0.42 },
  // No columns → the screen's own fields, in reading order.
  defaults: { title: 'Saved records', pageSize: 10, actions: ['new', 'edit', 'delete'], openIn: 'popup' },
  // editScreen: the id of the screen Edit and New open — in a POPUP, or as a
  // PAGE of the app's own (openIn: 'page', which calls onOpenRecord and lets
  // the app navigate), or BESIDE the list (openIn: 'side' — a reader panel on
  // the right; full screen on a phone). Without one, Edit opens the row in this screen's own
  // fields (a list on a form).
  // rowsFrom: rows a registered function works out (event "listRows") —
  // with its search box, filter chips and their counts — instead of one
  // table's records. See buttons.js.
  props: ['title', 'source', 'belongsTo', 'editScreen', 'newScreen', 'openIn', 'columns', 'pageSize', 'actions', 'rowsFrom', 'search', 'filters', 'pick', 'download', 'kpis', 'dateRange', 'refreshEvery', 'rowOpen', 'openLink', 'rowMenu', 'highlight', 'dim', 'grow', 'layout', 'bulkAdd', 'empty', 'newLabel', 'style'],
  validation: [],
  styles: ['fontFamily', 'fontSize', 'color', 'background', 'borderColor', 'borderWidth', 'borderRadius'],
  properties: [
    {
      key: 'list',
      title: 'List',
      fields: [
        { path: 'props.title', label: 'Title', type: 'text' },
        { path: 'props.source', label: 'Records from', type: 'listTable', help: 'Blank → the table this screen saves to' },
        // THE LINK BACK. A sub-table on a form — this material's
        // characteristics, this order's lines — is rows of another table that
        // belong to THIS record. Without it a list of another table shows
        // every row in the app, and New saves a row belonging to nothing.
        { path: 'props.belongsTo', label: 'Belonging to', type: 'text',
          help: 'The column on those records that points back at this one, e.g. materialId. ' +
                'It is filled in automatically on New and never shown.' },
        { path: 'props.editScreen', label: 'Edit in', type: 'screen', help: 'The screen Edit and New open' },
        { path: 'props.newScreen', label: 'New opens', type: 'screen', help: 'Blank → the same as "Edit in". For a list whose rows open a view, while New opens the form' },
        { path: 'props.openIn', label: 'Opens in', type: 'select', options: [
          { value: 'popup', label: 'A popup' },
          { value: 'page', label: 'A page of its own' },
          { value: 'side', label: 'Beside the list' }
        ], help: 'A page asks the app to go there — see onOpenRecord. Beside: the row\'s screen in a panel on the right, the list still usable (full screen on a phone)' },
        { path: 'props.pageSize', label: 'Rows per page', type: 'number' }
      ]
    },
    {
      key: 'rows',
      title: 'Rows from a function',
      fields: [
        { path: 'props.rowsFrom', label: 'Rows from', type: 'function', event: 'listRows',
          help: 'A function of the app that works the rows out — instead of reading one table. Blank → the table above.' },
        { path: 'props.search.placeholder', label: 'Search box hint', type: 'text', help: 'Blank → no search box. Needs "Rows from".' },
        { path: 'props.filters', label: 'Filter chips', type: 'filters', help: 'The first is where the list starts. The function counts each.' },
        { path: 'props.kpis', label: 'KPI cards', type: 'filters', help: 'Counts above the table, for the date range. A click shows that card\'s rows; another click lets go. The function counts each.' },
        { path: 'props.dateRange', label: 'Date range', type: 'dateRange', presets: DATE_PRESETS,
          help: 'A From–To range above the table, starting at the one chosen here. The function is asked for its rows and counts in it.' },
        { path: 'props.refreshEvery', label: 'Refresh every (seconds)', type: 'number', help: 'For rows whose text changes with time, like "2h ago". Blank → never.' },
        { path: 'props.empty', label: 'When there is nothing', type: 'text', help: 'Blank → "Nothing here yet."' },
        { path: 'props.layout', label: 'Rows as', type: 'select', options: [
          { value: 'table', label: 'A table' },
          { value: 'cards', label: 'Cards — large pictures, for a phone' }
        ], help: 'Cards: the first column is each card\'s heading, an "items" column its pictures, the rest lines. Needs "Rows from".' },
        { path: 'props.rowOpen', label: 'A click on a row opens it', type: 'toggle' },
        { path: 'props.openLink', label: 'Opens the address in', type: 'text',
          help: 'A field of the row holding a place in the app ("/journey/…") — a click goes there (onOpenRecord gets it as link) instead of opening a screen. Needs "Rows from".' },
        { path: 'props.highlight', label: 'Mark rows where', type: 'text', help: 'A field of the row; a row where it is true is marked — "isNew".' },
        { path: 'props.grow', label: 'As tall as its rows', type: 'toggle',
          help: 'The page grows with the list instead of the list scrolling in its box. Only for a list that is the screen\'s one control.' }
      ]
    },
    { key: 'columns', title: 'Columns', fields: [{ path: 'props.columns', label: 'Columns', type: 'columns' }] },
    { key: 'actions', title: 'Actions', fields: [
      { path: 'props.actions', label: 'Actions', type: 'actions' },
      { path: 'props.bulkAdd', label: 'Add several at once', type: 'toggle',
        help: 'An "Add several" button beside New: the edit screen\'s fields as a grid, one row per record, saved in one go. Rows can be pasted from a spreadsheet. Needs "Edit in" and New.' }
    ] },
    ...styleGroups(['fontFamily', 'fontSize', 'color', 'background', 'borderColor', 'borderWidth', 'borderRadius'])
  ]
}

// A TABLE OF ROWS THE WORKFLOW HANDS THE SCREEN — the unmatched bank lines
// a person reviews — with a tick per row. Its value is the rows ticked, under
// its name (default `selected`), so the step's output.selected is what the
// person chose. The rows come from a binding to the screen's inputs
// (`rows: '{params.lines}'`), filled by the workflow step's `values`.
//
// Not a list: a list reads a database table; this shows what the run already
// has, and saves nothing of its own (no column: columnForField ignores it).
CONTROLS.table = {
  type: 'table',
  label: 'Table',
  group: 'Data',
  input: true,
  valueType: 'array',
  defaultSize: { w: 0.92, h: 0.42 },
  defaults: { label: 'Rows', rows: '{params.rows}', selectable: true, columns: '' },
  props: ['name', 'label', 'required', 'rows', 'columns', 'selectable', 'validation', 'style'],
  validation: ['minItems', 'maxItems'],
  styles: ['fontFamily', 'fontSize', 'color', 'background', 'borderColor', 'borderWidth', 'borderRadius'],
  properties: [
    FIELD_BASICS(),
    {
      key: 'table',
      title: 'Rows',
      fields: [
        { path: 'props.rows', label: 'Rows from', type: 'text',
          help: 'One of this screen\'s inputs, e.g. {params.lines}. The workflow step fills it.' },
        { path: 'props.columns', label: 'Columns', type: 'text',
          help: 'Which, in order, e.g. ref, amount, date. Blank: every column of the first row.' },
        { path: 'props.selectable', label: 'A tick per row', type: 'checkbox',
          help: 'The ticked rows are what this field gives the workflow.' }
      ]
    },
    {
      key: 'validation',
      title: 'Validation',
      fields: [
        { path: 'props.validation.minItems', label: 'Tick at least', type: 'number' },
        { path: 'props.validation.maxItems', label: 'Tick at most', type: 'number' }
      ]
    },
    ...styleGroups(['fontFamily', 'fontSize', 'color', 'background', 'borderColor', 'borderWidth', 'borderRadius'])
  ]
}

/** The columns a table shows: its own list, else every key of the first row. */
export function tableColumns(p, rows) {
  const listed = String((p && p.columns) || '').split(',').map((c) => c.trim()).filter(Boolean)
  if (listed.length) return listed
  const first = (rows || []).find((r) => r && typeof r === 'object')
  return first ? Object.keys(first) : []
}

// A FORM INSIDE THIS ONE — Access's subform. Another published form, drawn
// inline with its own fields, saving into ITS OWN table: this employee's bank
// details. One record of it belongs to each record of this one, through
// `belongsTo` — the column on that form pointing back here, as on a sub-table
// list. Several records of it is a List, not this.
//
// Nothing of it is stored in this screen's table: it is not an input, so it
// adds no column. Save writes this record first, then the subform's, with
// this record's id in its link column.
CONTROLS.subform = {
  type: 'subform',
  label: 'Form',
  group: 'Data',
  input: false,
  defaultSize: { w: 0.92, h: 0.32 },
  defaults: { title: '' },
  props: ['title', 'screen', 'belongsTo', 'style'],
  validation: [],
  styles: ['borderColor', 'borderWidth', 'borderRadius'],
  properties: [
    {
      key: 'subform',
      title: 'Form',
      fields: [
        { path: 'props.title', label: 'Title', type: 'text', help: 'Shown above it. Blank → none' },
        { path: 'props.screen', label: 'Form', type: 'form', help: 'The published form drawn here, saving into its own table' },
        { path: 'props.belongsTo', label: 'Linked by', type: 'text',
          help: 'The field on that form that points back at this record, e.g. employeeId. ' +
                'Filled in on save and never shown.' }
      ]
    },
    ...styleGroups(['borderColor', 'borderWidth', 'borderRadius'])
  ]
}

// A PANEL OF BUTTONS, each the name of a function the app registered (event
// "button") and the parameters it is given — eight status buttons are one
// function with eight `status` values. Whether one shows, and whether it is
// greyed out, are conditions on the record the screen is about. The press
// runs on the server, which reads the button from the PUBLISHED screen, so
// nobody can send a function or parameters of their own. See buttons.js.
CONTROLS.buttons = {
  type: 'buttons',
  label: 'Buttons',
  group: 'Actions',
  input: false,
  defaultSize: { w: 0.92, h: 0.07 },
  defaults: { buttons: [] },
  props: ['title', 'buttons', 'place', 'style'],
  validation: [],
  styles: ['fontFamily', 'fontSize', 'color', 'background', 'borderColor', 'borderWidth', 'borderRadius'],
  properties: [
    {
      key: 'buttons',
      title: 'Buttons',
      fields: [
        { path: 'props.title', label: 'Title', type: 'text', help: 'Shown before the buttons. Blank → none' },
        { path: 'props.place', label: 'Where', type: 'select', options: [{ value: '', label: 'Where it is placed' }, { value: 'footer', label: 'Beside Save and Cancel' }],
          help: 'Beside Save and Cancel: in the form\'s bottom row, not where it is placed' },
        { path: 'props.buttons', label: 'Buttons', type: 'buttons' }
      ]
    },
    ...styleGroups(['fontFamily', 'fontSize', 'color', 'background', 'borderColor', 'borderWidth', 'borderRadius'])
  ]
}

// A RECORD'S FEED — comments and the record's history in one list, newest
// first, with a box under it to write a comment. The entries are worked out
// by a function of the app (event "feedEntries", named in entriesFrom) given
// the record; a comment is saved through a form of the app (compose.screen),
// so its rules and events apply. See feed.js.
CONTROLS.feed = {
  type: 'feed',
  label: 'Comments & history',
  group: 'Data',
  input: false,
  defaultSize: { w: 0.92, h: 0.5 },
  defaults: { title: 'Comments', order: 'newest' },
  props: ['title', 'entriesFrom', 'compose', 'convert', 'entryButtons', 'order', 'eventsSwitch', 'refreshEvery', 'empty', 'style'],
  validation: [],
  styles: ['fontFamily', 'fontSize', 'color', 'background', 'borderColor', 'borderWidth', 'borderRadius'],
  properties: [
    {
      key: 'feed',
      title: 'Feed',
      fields: [
        { path: 'props.title', label: 'Title', type: 'text', help: 'Shown above it. Blank → none' },
        { path: 'props.entriesFrom', label: 'Entries from', type: 'function', event: 'feedEntries',
          help: 'A function of the app that returns this record\'s comments and history' },
        { path: 'props.order', label: 'Order', type: 'select', options: [
          { value: 'newest', label: 'Newest first' },
          { value: 'oldest', label: 'Oldest first' }
        ] },
        { path: 'props.eventsSwitch', label: '"Comments only" switch', type: 'toggle', help: 'Lets people hide the history and read only what was said' },
        { path: 'props.refreshEvery', label: 'Refresh every (seconds)', type: 'number', help: 'At least 10. Blank → only when something is posted' },
        { path: 'props.empty', label: 'When there is nothing', type: 'text', help: 'Blank → "Nothing here yet."' }
      ]
    },
    {
      key: 'compose',
      title: 'Writing a comment',
      fields: [
        { path: 'props.compose.screen', label: 'Saved through', type: 'form', help: 'The form a comment is saved in — its rules and events apply. Blank → nobody can write here' },
        { path: 'props.compose.linkField', label: 'Linked by', type: 'text', help: 'The field on that form pointing back at this record, e.g. orderId' },
        { path: 'props.compose.textField', label: 'Text field', type: 'text', help: 'The field the comment is saved in, e.g. body' },
        { path: 'props.compose.fileField', label: 'File field', type: 'text', help: 'The file field on that form, for a photo or document. Blank → text only' },
        { path: 'props.compose.placeholder', label: 'Hint in the box', type: 'text' },
        { path: 'props.compose.button', label: 'Button', type: 'text', help: 'Blank → "Post"' }
      ]
    },
    {
      key: 'convert',
      title: 'Turning a comment into a task',
      fields: [
        { path: 'props.convert.screen', label: 'Becomes a', type: 'form', help: 'The form a comment opens in, filled in from it — e.g. the task form. Blank → comments stay comments' },
        { path: 'props.convert.linkField', label: 'Linked by', type: 'text', help: 'The field on that form pointing back at this record, e.g. orderId' },
        { path: 'props.convert.label', label: 'Button', type: 'text', help: 'On each comment. Blank → "Convert"' },
        { path: 'props.convert.openScreen', label: 'Opens in', type: 'form', help: 'The screen the record it became opens in, from the comment. Blank → shown, not opened' }
      ]
    },
    ...styleGroups(['fontFamily', 'fontSize', 'color', 'background', 'borderColor', 'borderWidth', 'borderRadius'])
  ]
}

// A RECORD'S DETAILS — what is known about one record, read only, in
// sections, worked out by a function of the app (event "recordDetails",
// named in detailsFrom) given the record — so it can show what is not a
// column. A "More" button, when the function says there is more, asks again
// for the rest. See details.js.
CONTROLS.details = {
  type: 'details',
  label: 'Details',
  group: 'Data',
  input: false,
  defaultSize: { w: 0.92, h: 0.3 },
  defaults: { title: '', columns: 2 },
  props: ['title', 'detailsFrom', 'columns', 'moreLabel', 'empty', 'rowButtons', 'style'],
  validation: [],
  styles: ['fontFamily', 'fontSize', 'color', 'background', 'borderColor', 'borderWidth', 'borderRadius'],
  properties: [
    {
      key: 'details',
      title: 'Details',
      fields: [
        { path: 'props.title', label: 'Title', type: 'text', help: 'Shown above it. Blank → none' },
        { path: 'props.detailsFrom', label: 'Details from', type: 'function', event: 'recordDetails',
          help: 'A function of the app that returns what is known about this record, in sections' },
        { path: 'props.columns', label: 'Sections side by side', type: 'select', options: [
          { value: 1, label: 'One' }, { value: 2, label: 'Two' }, { value: 3, label: 'Three' }
        ], help: 'On a phone they are always one under another' },
        { path: 'props.moreLabel', label: '"More" button', type: 'text', help: 'Blank → "More". Shown only when the function says there is more' },
        { path: 'props.empty', label: 'When there is nothing', type: 'text', help: 'Blank → nothing is shown' }
      ]
    },
    ...styleGroups(['fontFamily', 'fontSize', 'color', 'background', 'borderColor', 'borderWidth', 'borderRadius'])
  ]
}

// A grid of large tiles, each a place in the app to go to — the app's own
// menu, handed in by the host (tiles.js). For a Home page.
CONTROLS.tiles = {
  type: 'tiles',
  label: 'Menu tiles',
  group: 'Data',
  input: false,
  defaultSize: { w: 0.92, h: 0.3 },
  defaults: { title: '' },
  props: ['title', 'exclude', 'style'],
  validation: [],
  styles: ['fontFamily', 'fontSize', 'color', 'background', 'borderColor', 'borderWidth', 'borderRadius'],
  properties: [
    {
      key: 'tiles',
      title: 'Menu tiles',
      fields: [
        { path: 'props.title', label: 'Title', type: 'text', help: 'Shown above them. Blank → none' },
        { path: 'props.exclude', label: 'Leave out', type: 'text',
          help: 'Menu keys not to show, comma separated — the page itself (Home). The tiles are the app\'s menu: each person sees what they may open' }
      ]
    },
    ...styleGroups(['fontFamily', 'fontSize', 'color', 'background', 'borderColor', 'borderWidth', 'borderRadius'])
  ]
}

// A RECORDED SESSION — questions one at a time while the camera records one
// continuous video, sent in pieces as it records; one screen, full screen and
// staying on the page enforced or noted (recorder.js). The questions and where
// the video goes are the app's, handed in (`recording`). For a video
// interview, an exam. Web only — a phone is told to open it on a computer.
CONTROLS.recorder = {
  type: 'recorder',
  label: 'Recorder',
  group: 'Data',
  input: false,
  defaultSize: { w: 0.92, h: 0.6 },
  defaults: { title: '' },
  props: ['title', 'intro', 'microphone', 'singleScreen', 'fullScreen', 'onLeave', 'chunkSeconds', 'maxMinutes', 'maxHeight', 'videoBitsPerSecond', 'uploadFrom', 'uploadRetrySeconds', 'resendLabel', 'startLabel', 'doneText', 'style'],
  validation: [],
  styles: ['fontFamily', 'fontSize', 'color', 'background', 'borderColor', 'borderWidth', 'borderRadius'],
  properties: [
    {
      key: 'recorder',
      title: 'Recorder',
      fields: [
        { path: 'props.title', label: 'Title', type: 'text', help: 'Shown above it before the start. Blank → none' },
        { path: 'props.intro', label: 'Before the start', type: 'textarea', help: 'What the person reads beside their camera, before Start' },
        { path: 'props.startLabel', label: 'Start button', type: 'text', help: 'Blank → "Start"' },
        { path: 'props.doneText', label: 'At the end', type: 'textarea', help: 'Shown once the video is sent. Blank → "Thank you — your answers have been sent."' }
      ]
    },
    {
      key: 'rules',
      title: 'What is enforced',
      fields: [
        { path: 'props.microphone', label: 'Record sound', type: 'toggle', help: 'On by default' },
        { path: 'props.singleScreen', label: 'One screen only', type: 'toggle', help: 'On by default. Only Chrome and Edge can tell — other browsers are asked to switch' },
        { path: 'props.fullScreen', label: 'Full screen', type: 'toggle', help: 'On by default. Leaving it is noted and asks to return' },
        { path: 'props.onLeave', label: 'Leaving the page', type: 'select', options: [
          { value: 'log', label: 'Noted for the reviewer' }, { value: 'end', label: 'Ends the session' }
        ], help: 'Another tab or window. Always noted' },
        { path: 'props.maxMinutes', label: 'At most (minutes)', type: 'number', min: 1, max: 240, help: 'The session ends by itself then. Blank → 90' },
        { path: 'props.chunkSeconds', label: 'Send every (seconds)', type: 'number', min: 2, max: 30, help: 'How often a piece of the video is sent. Blank → 5' },
        { path: 'props.maxHeight', label: 'Video height (lines)', type: 'number', min: 144, max: 2160, help: 'The camera picture asked for, e.g. 720 or 480. Blank → what the camera gives' },
        { path: 'props.videoBitsPerSecond', label: 'Video quality (bits per second)', type: 'number', min: 100000, max: 8000000, help: 'Recorded small from the start, e.g. 700000 (700 kbit/s, about 300 MB an hour). Blank → the browser\'s own, about 2–3 Mbit/s' }
      ]
    },
    {
      key: 'upload',
      title: 'Where the video goes',
      fields: [
        { path: 'props.uploadFrom', label: 'Send straight to storage with', type: 'function', event: 'uploadLink',
          help: 'A function that makes a signed link (e.g. with s3-upload-link): at the end the whole video goes there from the browser, not through the server. Blank → every piece through the server' },
        { path: 'props.uploadRetrySeconds', label: 'If not sent, try again for (seconds)', type: 'number', min: 0, max: 1800,
          help: 'With "Send straight to storage": a video the storage did not take is kept on the page and tried again by itself this long, then a button sends it again. e.g. 180. Blank or 0 → one try' },
        { path: 'props.resendLabel', label: 'Send again button', type: 'text', help: 'Shown after those seconds. Blank → "Save and send"' }
      ]
    },
    ...styleGroups(['fontFamily', 'fontSize', 'color', 'background', 'borderColor', 'borderWidth', 'borderRadius'])
  ]
}

export const LABEL_VARIANTS = ['heading', 'subheading', 'text']

/** The sizes a label preset starts from, in px at the design width. */
export const LABEL_PRESETS = {
  heading: { fontSize: 26, fontWeight: 700 },
  subheading: { fontSize: 18, fontWeight: 600 },
  text: { fontSize: 14, fontWeight: 400 }
}

// EVERY INPUT MAY BE HIDDEN: a column the form keeps and saves, never drawn —
// what the server fills in itself (done by, added by). Added to each input
// here, once, rather than in every control's own list.
Object.values(CONTROLS).forEach((c) => { if (c.input && !c.props.includes('hidden')) c.props.push('hidden') })
// EVERY INPUT MAY BE SHOWN ONLY WHEN IT APPLIES (shownWhen.js): `when`, and a
// choice's `hideIfOnlyOption`.
Object.values(CONTROLS).forEach((c) => { if (c.input && !c.props.includes('when')) c.props.push('when', 'hideIfOnlyOption') })

/** Palette order: grouped, in declaration order. */
export function controlGroups(controls = CONTROLS) {
  const groups = []
  Object.values(controls).forEach((c) => {
    let g = groups.find((x) => x.title === c.group)
    if (!g) { g = { title: c.group, controls: [] }; groups.push(g) }
    g.controls.push(c)
  })
  return groups
}

/** A registry with extra or replaced controls, leaving the built-ins untouched. */
export function withControls(extra, base = CONTROLS) {
  return { ...base, ...extra }
}
