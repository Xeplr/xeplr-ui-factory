// The model alone — no React, no CSS. Runs in node: a server checking a
// submission, the CLI, tests, or Claude writing a screen.
//
//   import { screenFromSpec, validateDocument, formSchema } from '@xeplr/ui-factory/model'

export { CONTROLS, OPTION_ID, OPTION_LABEL, LABEL_VARIANTS, LABEL_PRESETS, LIST_ACTIONS, LIST_OPEN_IN, STYLE_KEYS, SCREEN_STYLE_KEYS, FONT_FAMILIES, LAYOUTS, CHOICE_TYPES, STEP_LIMIT, MULTI_SEPARATOR, STEPPER_DISPLAYS, isTabs, FILE_KINDS, MAX_FILE_MB, IMAGE_EXTENSIONS, FILE_SOURCES, MAX_FILES, isImageFile, filePicker, acceptList, controlGroups, withControls } from './controls.js'
export {
  DOCUMENT_KIND, DOCUMENT_VERSION, SCREEN_LAYOUTS, DEFAULT_ASPECT, DEFAULT_WIDTH, MARGIN, GAP,
  createScreen, renameScreen, setScreenProperty, addControl, moveNode, setNodeProperty, getNodeProperty, removeNodes,
  inputNodes, readingOrder, contentBottom, camelName, slugify, uniqueFieldName, nextPosition,
  screenParams, paramsText, setScreenParams,
  steppers, stepsOf, stepOf, setNodeStep, nodesForSteps, resolveStep, reachableStep, nextOpenStep
} from './document.js'
export { validateDocument, assertValidDocument } from './validateDocument.js'
// An email, designed in blocks, and the HTML every mail client draws the same.
export {
  EMAIL_KIND, EMAIL_VERSION, EMAIL_WIDTH, EMAIL_WIDTH_MIN, EMAIL_WIDTH_MAX, EMAIL_FONTS, EMAIL_STYLE_DEFAULTS, EMAIL_ALIGNS, EMAIL_BLOCKS,
  MAX_EMAIL_BLOCKS, MAX_SUBJECT, MAX_PREHEADER, MAX_BLOCK_TEXT, BLOCK_GAP,
  escapeHtml, emailHref, emailImageSrc, formatText, plainText, withBlocks, emailBlockGroups,
  ANSWER_PREFIX, answerHref, answerOf, emailAsksAnswer, emailTracked,
  EMAIL_SETTINGS, emailErrorsByBlock, setColumnCount, emailValues, sampleValues, fillEmail, formatRowValue, ROW_FORMATS, emailRowFiles,
  createEmail, emailStyle, emailBlocks, findBlock, addBlock, setBlockProps, moveBlock, removeBlock, copyBlock, setEmailProperty,
  validateEmail, emailHtml, emailWarnings
} from './email.js'
// A Slack message, designed in Slack's own blocks against a sample of what a sender posts.
export {
  SLACK_KIND, SLACK_VERSION, SLACK_BLOCKS, SLACK_SETTINGS, SLACK_FORMATS, SLACK_LOCALE, SLACK_TIME_ZONE,
  MAX_SLACK_BLOCKS, MAX_SLACK_TEXT, MAX_SLACK_HEADER, MAX_SLACK_FIELDS, MAX_SLACK_BUTTONS, MAX_SLACK_LINE, MAX_LIST_ITEMS, MAX_SAMPLE_BYTES,
  slackBlockGroups, createSlack, addSlackBlock, setSlackBlockProps, moveSlackBlock, removeSlackBlock, copySlackBlock, findSlackBlock, setSlackProperty,
  validateSlack, slackErrorsByBlock, slackValues, samplePaths, valueAt, slackWhen, fillSlack, fillValues, isTimeZone, formatProblems
} from './slack.js'
// A message as plain words with {{values}}, for any sender (Slack today).
export {
  TEXT_KIND, TEXT_VERSION, MAX_TEXT, TEXT_SETTINGS, TEXT_FORMATS, createText, setTextProperty, validateText, textValues, textSamplePaths, fillText
} from './text.js'
export { ROW_MENU_ACTIONS, ROW_RUN_KEYS, rowMenuButton, rowMenuButtons, journeyOf, progressOf, stepRowsOf, menuItemsFor } from './listRows.js'
// A screen's events: functions picked by name, run on the server.
export { SCREEN_EVENTS, SCREEN_EVENT_KEYS, DECIDE_EVENT, FUNCTION_NAME, screenFunctions, missingFunctions, functionProblems, setEvent, functionsFor } from './events.js'
// Buttons and lists whose rows a function works out — names and values only.
export {
  BUTTON_EVENT, LIST_ROWS_EVENT, ROW_DETAILS_EVENT, BUTTON_VARIANTS, COLUMN_DISPLAYS, LIST_LAYOUTS, BADGE_TONES, COLUMN_ICONS, NOTE_INPUT, FILES_INPUT, CONDITION_OPERATORS,
  conditionMet, buttonShown, buttonDisabled, buttonPressed, screenButtons, nodeButtons, buttonById, buttonInput, askFile, askFileProblem, askFields, askFieldStart, askFieldValues, askChoiceOptions, askDayLimit, ASK_FIELD_TYPES, CHOICE_DISPLAYS, fedChoiceStart, ROW_FIELD_TYPES, MAX_ASK_ROWS, emptyRow, startRowsOf, startedRowsFields, BUTTON_OPTIONS_EVENT, FIELD_OPTIONS_EVENT, MAX_FIELD_OPTIONS, fieldOptionsOf, MAX_CHECKLIST_OPTIONS, MAX_OPTION_CODES, checklistOptionsOf, tickByCode, chooseByCode, checklistFields, isFedChoice, nodeFunctions, paramProblems, optionValues
} from './buttons.js'
// An autocomplete field's suggestions — what a suggest function may answer, and what picking one writes.
export { SUGGEST_EVENT, MAX_SUGGESTIONS, DEFAULT_MIN_CHARS, MAX_SUGGEST_QUERY, suggestionsOf, shouldSuggest, pickValues, MAX_CODE, MAX_SCAN_MISS, sameCode, suggestionForCode, missMessage, MAX_TAGS, MAX_TAG_QTY, isTagField, tagLimit, addTag, setTagQty, removeTag, tagsOf } from './suggest.js'
// Text with suggestions inside a sentence (SuggestTextBox): the word at the cursor, taking one.
export { wordAt, takeSuggestion, shouldSuggestWord, suggestionsList } from './suggestText.js'
// A record's feed: comments and its history, from a function (event "feedEntries").
export { FEED_EVENT, FEED_KINDS, FEED_ORDERS, MAX_FEED_ENTRIES, MAX_ENTRY_TEXT, MAX_ENTRY_BUTTONS, MIN_FEED_REFRESH, CARD_TONES, MAX_CARD_TICKS, MAX_ENTRY_FILES, fileViewKind, entriesOf, entryButtonsOf, shownEntries, initials, composeValues, convertParams, feedProblems } from './feed.js'
// A record's details: read-only sections from a function (event "recordDetails").
export { DETAILS_EVENT, MAX_SECTIONS, MAX_ROWS, MAX_ITEMS, MAX_DETAIL_TEXT, MAX_JOURNEY_TABS, MAX_VIDEO_MARKS, MAX_VIDEO_SRC, safeHref, safeVideoSrc, videoMarksOf, detailsOf, detailsProblems, rowButtonFor, MAX_ROW_BUTTON_VALUES } from './details.js'
// Which pages are drawn from documents and which are web only (ui/pages.json).
export { checkInventory, routesIn, pageWarnings, webOnlyMenus } from './pagesInventory.js'
export { guardChange, textAfter, hookOutput } from './uiGuard.js'
export { formSchema, initialValues, parseInput, validateValues, fieldError, sameId, optionValue, chooseable, saveState, recordValues, displayValue, listCellText, readText, readEmpty, READ_EMPTY, READ_AS_TEXT, fileLabel, isMultiFile, toDbValue, fromDbValue, listColumns, listSource } from './values.js'
export { screenFromSpec, screensFromSpec, entityNames, SPEC_HEIGHTS, ROW_GAP } from './generate.js'
export { scaffoldEntity } from './scaffold.js'
export { getAtPath, setAtPath } from './propertyPath.js'
export { createFactoryApi } from './remote.js'
export {
  STANDARD_COLUMNS, RESERVED_COLUMNS, MAX_IDENTIFIER,
  columnForField, storedNodes, tableForScreen, columnSql, widening, diffTables, migrationFor, nextMigrationName,
  createStatements, addStatements, alterStatement, dropStatement, columnFromDatabase, planTableChange, conversionFor
} from './tableSchema.js'
// A value with a {params.x} token is a binding; a plain value is a literal.
export { resolveBinding, isBinding, previousBinding } from './values.js'
// A code people can read out, unlike the record's own key.
export { codeFields, countedFields, generateCode } from './values.js'
export { FIELD_PRESETS, PATTERNS, INPUT_TYPES, presetFor, presetProps, suggestPreset, presetGroup, presetHints, convertField } from './presets.js'
export { createFlowsApi } from './flows.js'
export { createEmailApi } from './emails.js'
export { createDesignApi, createSlackApi, createTextApi, testTargetsOf } from './slacks.js'
export {
  FLOW_KIND, FLOW_VERSION, FLOW_END, FLOW_OPERATORS, VALUELESS_OPERATORS,
  createFlow, flowKey, addStep, uniqueStepKey, moveStep, setStep, removeStep,
  addTransition, setTransition, removeTransition, firstStep, reachableSteps, layoutFlow, validateFlow, describeWhen,
  arrowTargets, navigationOf, setNavigation,
  FLOW_OPERATOR_ALIASES, canonicalOperator,
  BUTTON_FIELD, FLOW_BUTTON_TONES, FLOW_BUTTON_NOTES, BUTTON_KEY,
  buttonsOf, buttonKey, buttonKeyProblem, isButtonTest, addButton, setButton, moveButton, removeButton
} from './flow.js'
// A function-fed list's date range: presets → days, and what a day is.
export { DATE_PRESETS, DATE_PRESET_VALUES, resolveRange, customRange, isDay, dayOf } from './listRange.js'

export { MAX_TILES, MAX_TILE_ACTIONS, tilesOf, tileGroups } from './tiles.js'
// A recorded session (video interview, exam): settings, checks, the steps, sending the video in order.
export {
  RECORDER_DEFAULTS, LEAVE_RULES, CHUNK_SECONDS, MAX_MINUTES, VIDEO_HEIGHT, VIDEO_BITS, THINK_SECONDS, ANSWER_SECONDS, MAX_QUESTIONS, RECORDER_EVENTS, ENDED_BY, MIME_TYPES, UPLOAD_LINK_EVENT, UPLOAD_RETRY_SECONDS,
  recorderSettings, questionsOf, sessionSeconds, environmentProblems, cameraProblem, pickMimeType, cameraConstraints, recordingOptions, uploadLinkOf, sendsWhole, keepsUnsent,
  initialSession, sessionStep, secondsLeft, createChunkQueue, RETRY_DELAYS
} from './recorder.js'
export { addNewItems, addParamsOf, checkAddNew, madeValue, suggestionFor, ADD_NEW_VALUE } from './addNew.js'
export { createRequestSlots, isAbortError } from './requests.js'
// A dropdown narrowed by another's choice (filterBy) — what it offers, and what a change empties.
export { filterOf, narrowOptions, dependentsOf, clearStale, dependsOnOf, dependsValues, fedDependentsOf, optionsSourceOf, VALUE_TEXT_TYPES } from './dependent.js'
export { foldsOf, foldOpen, foldedIds, foldKey, foldProblems, newLabelOf, newLabelProblem } from './fold.js'
