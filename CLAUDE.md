# @xeplr/ui-factory — map

Design data-entry screens on `@xeplr/ui-canvas`, save them as JSON **screen documents**, run them
as forms/lists on the web and (via `./native`) in React Native. Browser half of `@xeplr/factory`
(server: routes, real tables, functions); used by `@xeplr/cli` apps (Configure UI, taskie, Rental
Desk) and inside `@xeplr/ui-workflow`'s designer. It has NO database and runs NO app code: storage
is the host's, every button/list/event names a server function. User docs: README, AUTHORING.md
(how Claude drafts screens), DESIGN.md (decisions).

## The model: screen → nodes → buttons/functions
- **Screen document** (`src/document.js`): `{ kind: 'xeplr-screen', version, id, name, source?, units: 'fraction', aspect, width, style, params?, events?, nodes: [{ id, type, x, y, w, h, z, props }] }`. Geometry = fractions of width. Pure, immutable edit functions.
- **Control registry** (`src/controls.js` → `CONTROLS`): one entry per `type` (inputs, `stepper`, `label`, `list`, `table`, `subform`, `buttons`, `details`, `feed`, `tiles`…) — palette, property panel, checker and `formSchema` all read it.
- **Buttons** (`src/buttons.js`): a button = `action` (function name) + `params`, plus `ask` (note/fields/rows/file), `when`/`disabledWhen`/`pressedWhen` conditions (`buttonShown`/`buttonDisabled`/`buttonPressed`), `opens` (a screen). Lists with `rowsFrom` are function-fed (`listRows` event).
- **Function events**: `button`, `listRows`, `rowDetails`, `buttonOptions` (`buttons.js`), `suggest` (`suggest.js`), `feedEntries` (`feed.js`), `recordDetails` (`details.js`), screen events `beforeLoad/beforeSave/afterSave/beforeDelete/onError` (`events.js` → `SCREEN_EVENTS`). All run on the server; `functionProblems(doc, registry)` checks names.
- **Flow** (`src/flow.js`): `{ kind: 'xeplr-flow', steps: [{ stepKey, screen, transitions: [{ when, target }] }] }`; run by the app's workflow service, not here.

## Where things are
Model (React-free, `@xeplr/ui-factory/model` = `src/model.js` re-exports):
- `document.js` (create/add/move/set/remove, steps), `controls.js`, `validateDocument.js` (`validateDocument` → `{ ok, errors: [{ path, message }] }`, `assertValidDocument`)
- `values.js` — `initialValues`, `parseInput`, `validateValues`, `formSchema` (→ `@xeplr/schema-handler`), `saveState`, `listColumns`, `resolveBinding` (`{params.x}`), `generateCode`
- `suggestText.js` — text with suggestions INSIDE a sentence (`SuggestTextBox`): `wordAt`, `takeSuggestion` (a word at the cursor, or `replace: 'all'`), `shouldSuggestWord`, `suggestionsList`; controller `useSuggestText.js` (debounce, newer aborts older, unmount aborts, keys); view `designs/SuggestTextBox.jsx`. The host supplies `suggest(text, caret, { signal })`; `onTake(item, out)` tells it which item was taken (Ask sends a picked value's column with the question).
- `buttons.js`, `suggest.js`, `feed.js`, `details.js`, `tiles.js` (menu tiles; a tile's `actions` + `next`), `listRows.js` (row menus), `listRange.js` (date presets), `events.js`, `tones.js`
- `addNew.js` — "＋ New…" in a choice: `addNewItems` (a screen key, or `[{ label, screen | creator, params }]`), `checkAddNew` (validateDocument), `madeValue`, `suggestionFor`, `ADD_NEW_VALUE`; the controller's `addNewFor`/`startAdd` (screen → the popup with `adding`; `popupSave` picks the id) / `adding`, `finishAdd`, `cancelAdd` (creators: the host's `creators` prop, drawn by `FactoryScreen` `renderCreator` / `NativeScreen`)
- `generate.js` (`screenFromSpec`, `screensFromSpec`), `scaffold.js` (`scaffoldEntity`), `presets.js` (ready-made fields), `masters.js`, `bulk.js` (paste grid)
- `email.js` — the EMAIL document (`kind: 'xeplr-email'`, blocks top to bottom, not the canvas): `EMAIL_BLOCKS` (heading, text, image, button, divider, space, rows = a table of rows (marker in `emailHtml`, drawn by `fillEmail` from `values[source]` AFTER the values — `rowsTableHtml`/`rowsTableText`, `formatRowValue`, `ROW_FORMATS`, `emailRowFiles` (rows past the limit to attach, `rest` xlsx/csv); editors `RowsSource`/`RowsColumns` in `BlockFields.jsx` from `values` marked `list: true`), columns; each `html`/`text`/`check`), `withBlocks` (host blocks, e.g. the suite's Form), edits (`createEmail`, `addBlock`, `setBlockProps`, `moveBlock`, `removeBlock`, `copyBlock`), `validateEmail` (also via `validateDocument`), `emailHtml` (→ subject/preheader/html/text, `{{values}}` left in), `emailValues`, `fillEmail` (one recipient's copy, AFTER the HTML is made: values escaped, link values checked, `link`/`pixel` for tracking), `emailWarnings` (hand-written HTML)
- `slack.js` — the SLACK document (`kind: 'xeplr-slack'`, Block Kit blocks top to bottom, a `sample` of what a sender posts): `SLACK_BLOCKS` (header, text, fields, list = "Each item", table (Block Kit `table`: bold `rich_text` heading row, `raw_text` cells, `NUMBERISH` columns right-aligned, others wrapped; `MAX_TABLE_ROWS` 98 + "and N more", `MAX_TABLE_COLUMNS`, `MAX_TABLE_CHARS`; editor type `columns` = SlackBuilderSample's `Pairs`), image, buttons, divider, context; each `check`/`make`), `SLACK_FORMATS` (`{{x|money}}`…), edits = email.js's (`addSlackBlock` refuses columns), `validateSlack`, `fillSlack(doc, posted, { draft })` (marks first, values after, escaped; bad link → `SLACK_BAD_VALUE`), `slackWhen` (only-when via `buttons.js` `conditionMet`), `samplePaths`, `slackValues`
- `text.js` — the TEXT document (`kind: 'xeplr-text'`, plain words + `{{values}}`, a `sample`; any sender, Slack today): `createText`, `setTextProperty`, `validateText`, `fillText(doc, posted, { draft })` (values via slack.js `fillValues` — same formats/time zones; NOTHING escaped, the sender escapes), `textValues`, `textSamplePaths`. slack.js exports the shared `fillValues`, `formatProblems`, `isTimeZone`
- `tableSchema.js` — form → table: `tableForScreen`, `planTableChange`, `migrationFor`, `diffTables`
- `remote.js` — `createFactoryApi({ fetch, fetchFile, base })` → `/factory/*` calls + `screenProps` / `builderProps` bundles; every call takes an optional `signal` (in its object, or a last `{ signal }`) passed to fetch only when given
- `requests.js` — `createRequestSlots()` (`start(key)` aborts the request before in that place, `finish`, `abortAll`), `isAbortError`; hook `useRequestSlots.js` aborts all on unmount
- `jsonApi.js` (`jsonCaller(fetch, base)` — one JSON request, both fetch kinds, refusals as Errors with status/code/errors/field; used by the two clients below), `slacks.js` (`createDesignApi` → loadDesign/saveDesign/samples/channels/sendTest over a host's `/factory/<kind>/` routes; `createSlackApi`/`createTextApi` are it; `testTargetsOf`),
- `emails.js` (`createEmailApi` → list/load/save/totals over `@xeplr/email`'s `/email-templates` routes, each with `{ signal }`), `flows.js` (`createFlowsApi` → `runnerProps`/`builderProps`), `screenSource.js` (screens for ui-workflow), `pagesInventory.js` (ui/pages.json web-only check), `uiGuard.js` (`guardChange`/`textAfter`/`hookOutput`: the apps' Claude Code hook — asks the person before UI is drawn by hand), `phoneMenu.js`, `urlState.js`, `propertyPath.js`, `portalHost.js`
Controllers (hooks, no JSX):
- `useFactoryScreen.js` — the big one: values, dirty/Save, options, lists, popups, buttons, subforms; composes `useFeeds.js`, `useRecordDetails.js`, `useFilePreview.js`, `useUrlPlaces.js`
- `useDocumentDraft.js` — the designers' shared draft: edits, dirty, Save (valid only), `statusOf`; used by `useEmailBuilder`, `useSlackBuilder`, `useTextBuilder`
- `useDesignParts.js` — the message designers' shared `useDesignSample` (typed/picked sample JSON) and `useDesignTest` (test target, sendTest, result); used by `useSlackBuilder` and `useTextBuilder`
- `useTextBuilder.js` — the text designer's controller: draft, sample, `values` (`textSamplePaths`), `preview` = `fillText(..., { draft: true })`, `errorsBy` (by setting), test
- `useSlackBuilder.js` — the Slack designer's controller: draft, selection in the URL, sample (typed JSON / `samples` = real calls), `values`/`lists` from `samplePaths`, `preview` = `fillSlack(..., { draft: true })`, `sendTest` (to the chosen of `testTargets`)
- `useEmailBuilder.js` — the email designer's controller: draft, selection + Desktop/Phone in the URL, add (after the selected, into its column), props, `setColumnCount`, Save (valid only), `sendTest`, `preview` = `emailHtml(..., { draft: true })`
- `useFactoryBuilder.js` (designer), `useFlowBuilder.js` (autosave `FLOW_AUTOSAVE_DELAY`), `useFlowRun.js`, `useScreenEvents.js`, `useFunctionCatalog.js`, `useFormFields.js`, `useScreenSource.js`, `useScreenDocument.js`
- `hooks.js` — `FactoryHooks` class (get/save/delete/actions; extend + `super`), resolved by `hookMethod`
Web designs (`src/designs/`, props only, `factory.css` `xeplr-factory-*`):
- `ScreenSample.jsx` (screen; dispatches per node to `ControlView.jsx`; buttons with `place: 'footer'` drawn in the footer before Cancel/Save, only on a plain footer), `ControlView.jsx` (every control; delegates to `ListView` (→ `FedList` for `rowsFrom`, `BulkAdd`, `listExtras`), `ButtonsView`, `FeedView`, `DetailsView`, `TilesView`, `FileField`), `ScreenModal.jsx`
- `BlockFields.jsx` — both block designers' `Fields` (own editors via `editors`) and `ValueText` ({{ suggestions as typed; "＋ Insert a value" opens every one when the host gives `values`)
- `DesignBar.jsx` — the Slack and text designers' bar (name, status, problems, test target, Send a test, Save, leave-page ask) and `SampleBox`
- `TextBuilderSample.jsx` — the text designer: words (left), what is sent for the sample (middle), sample (right); stacks under 900px
- `SlackBuilderSample.jsx` — the Slack designer, the email designer's layout: `SlackPreview` (Block Kit drawn as Slack does, click selects), `Mrkdwn`, editors `Pairs`/`LinkButtons`/`ListPath`
- `EmailBuilderSample.jsx` — the email designer: Palette (click-only), the draft HTML WRITTEN into a sandboxed frame (`EmailFrame`; srcDoc would reload and blank it), click selects `[data-block]`, `EmailPanel` with `EDITORS`, `ValueText` ({{ suggestions)
- `BuilderSample.jsx` + `Palette.jsx` + `PropertyPanel.jsx` (`EDITORS`), `FlowBuilderSample`, `FlowDesignerSample` (`FLOW_DESIGNER_TABS`), `FlowRunnerSample`, `ScreenEditorSample`; `styles.js` (style props → CSS)
Web pages: `src/pages.jsx` — `FactoryBuilder`, `EmailBuilder`, `EmailDesignerPage` (loads/saves a template by name through `createEmailApi`), `SlackBuilder`, `SlackDesignerPage` / `TextDesignerPage` (a design by id through `createDesignApi`, with samples and test channels — one `StoredDesign` underneath), `TextBuilder`, `FactoryScreen`, `FlowRunner`, `FlowBuilder`, `FlowDesigner`, `FlowDesignerPage`.
Native (`src/native/`, entry `index.js` = `@xeplr/ui-factory/native`):
- `NativeScreen.jsx` — same `useFactoryScreen`, controls in `readingOrder`; `Control` switch → `NativeList`, `NativeButtons`, `NativeDetails`, `NativeFeed`, `NativeTiles`, `NativeTable`, subform = nested `NativeScreen`; inputs → `inputs.jsx` `NativeInput`
- `pages.jsx` — `NativeFormRecords`, `NativeRecord`, `NativeMenu`, `NativeFlows` (no router; app handles `onOpen`/`onDone`); `NativeFlowRunner.jsx`
- `host.jsx` — `NativeHostProvider({ modules })` / `useNativeHost()`: Expo pickers/camera handed in, never imported
- `parts.jsx` (`Btn`, `Field`, `Sheet`, `PickList`), `theme.js` (`DARK`/`LIGHT`), `safeArea.js`, `noRouter.js` (stand-in for `react-router-dom`)
Other: `bin/xeplr-factory.js` (CLI: screens, migration, generate, validate, controls, schema, pages [--check|--strict], guard), `examples/` (entity + screens + pages), `dev/` (stand-in app for `npm run dev`).

## Flow
- Run: `createFactoryApi({ fetch: authFetch })` → `<FactoryScreen document {...api.screenProps} />` → `useFactoryScreen` → `validateDocument` (invalid → `ScreenSample` / `NativeScreen` render the problems, nothing else) → `inputNodes` → Save → `hook('save')` → `onSave(values, { id, screen })` → `POST /factory/records/:screen/save`.
- Button: `ButtonsView`/`NativeButtons` → controller `buttonsFor(node)` → `buttonInput()` → `pressButton` → `POST /factory/buttons/:screen/:button` (server runs the registered function).
- Design: `FactoryBuilder` → `useFactoryBuilder` → document.js edits → autosave `onSave` only when valid (`saveDraft`) → `onPublish` (`publish`, 409 asks `confirmDrop`/`confirmConvert`).

## To change X, edit Y
- New control type → `controls.js` (`CONTROLS` entry) + `designs/ControlView.jsx` + `native/NativeScreen.jsx` `Control` / `native/inputs.jsx` + checks in `validateDocument.js` + column in `tableSchema.js` → `columnForField`
- New property in the designer → `controls.js` entry's `properties` (+ an editor in `PropertyPanel.jsx` → `EDITORS` if a new `type`)
- What the checker refuses → `validateDocument.js`
- Field validation / parsing → `values.js` → `parseInput`, `validateValues`, `formSchema` (keep server parity)
- Button behaviour (conditions, ask, what a press sends) → `buttons.js`; drawing → `ButtonsView.jsx` / `NativeButtons.jsx`
- Function-fed list → `useFactoryScreen.js` (`listFor`) + `designs/FedList.jsx` / `native/NativeList.jsx`
- What a list's cells mean (dropdown names, Yes/No) → `useFactoryScreen.js` `borrows` / `fieldsFor` (a list screen, or a sub-table of another table, borrows its `editScreen`'s fields) + `ListView.jsx` `displayValue`
- "＋ New…" in a dropdown / autocomplete → `addNew.js` + `useFactoryScreen.js` (add-new block, `popupSave`) + `ControlView.jsx` (`DropdownView`, `SuggestionList`) + `native/inputs.jsx` (`adds`); a creator's popup → `pages.jsx` `FactoryScreen` `renderCreator`, `native/NativeScreen.jsx`
- Feed / details / tiles → `feed.js` + `useFeeds.js` / `details.js` + `useRecordDetails.js` / `tiles.js`; views `FeedView`/`DetailsView`/`TilesView` and `Native*`
- New server call → `remote.js` (add to `screenProps` or `builderProps` too)
- Spec → layout (Claude drafting) → `generate.js`; entity scaffold → `scaffold.js`; CLI → `bin/xeplr-factory.js`
- Form → table / publish plan → `tableSchema.js`
- URL state keys → `urlState.js` + `useUrlPlaces.js`
- What the apps' guard asks about (tags, folders) → `uiGuard.js` → `WEB_CONTROLS`/`PHONE_CONTROLS`, `guardChange()`; what the pre-commit refuses → `bin/xeplr-factory.js` `pages --check`
- An email block, or what the email HTML looks like → `email.js` → `EMAIL_BLOCKS`; keep `test/email.check.js` (browser) passing; its settings → the block's `properties`; the designer → `useEmailBuilder.js` / `EmailBuilderSample.jsx` (`test/emailBuilder.check.js`)
- A Slack block, or what a message looks like → `slack.js` → `SLACK_BLOCKS` (+ `SlackBlock` in `SlackBuilderSample.jsx` to draw it); keep `test/slack.test.js` and `test/slackBuilder.check.js` passing
- What a text message may hold, or how it fills → `text.js`; formats → `slack.js` `SLACK_FORMATS` (shared); the designer → `useTextBuilder.js` / `TextBuilderSample.jsx` (`test/text.test.js`, `test/textBuilder.check.js`)
- A new message-design kind → its model file + controller (compose `useDocumentDraft` + `useDesignParts`) + view (`DesignBar`, `SampleBox`) + a `StoredDesign` page in `pages.jsx`; the server side is `@xeplr/factory` `lib/designs.js` `KINDS`
- Phone menu → `phoneMenu.js`; phone host abilities → `native/host.jsx`

## Rules and traps
- Two renderers, one controller: web and native must both handle every control; the native side may import only `src/*.js`, `src/native/*` — never `designs/`, CSS, `react-dom`, `@xeplr/ui-table`, `@xeplr/ui-canvas` (enforced by `test/native.test.js`).
- Phone apps alias `react-router-dom` → `native/noRouter.js` in Metro so `@xeplr/ui-utils` URL state stays in memory.
- Screens hold no code: a button is a function name + params; parameters come from the document, never the request.
- Screen saves only on Save (one `onSave`); the builder autosaves drafts. Preview in `FactoryBuilder` passes no `onSave`/`onDelete` on purpose.
- Field names are column names (`tableSchema.js`); names in `lockedNames` are read-only; `STANDARD_COLUMNS` are reserved.
- Validation layer here is `validateDocument` on the document, not a selector check on a custom design.
- `remote.js` accepts both a `window.fetch` (Response) and `authFetch` (parsed body); keep both paths.
- No request runs for nobody (workspace rule): a new server call in `remote.js` takes `signal`; a controller that reads gives each effect run its own `AbortController` (aborted in the cleanup = newer request or unmount) or uses `useRequestSlots` for per-place calls (suggest, hover, checklist, details "More"). Not yet: `loadScreen` in `useScreenDocument`/`useFeeds`/popups, builder calls.
- Email HTML: tables + inline styles only — no `<style>`, media query, flexbox or positioning (Outlook draws through Word; Gmail apps drop `<style>`); columns stack by inline-block widths. `emailWarnings(emailHtml(...).html)` must stay empty. `{{values}}` are filled only by `fillEmail`, after rendering — never into the document first (a value would be read as markup).
- Popups portal into the `xeplr-theme-*` wrapper (`portalHost`), not `<body>`, to keep the theme. A popup over a popup ("＋ New" in a popup's form): `ScreenModal`'s Escape closes only the top one.
- `addNew` creators are NAMES in the document; the code is the host's `creators` prop — never put a function in a screen.

## Test
- `npm test` — runs each `test/*.test.js` as a plain node script (no framework, no services); `phone.check.js` is excluded.
- Key files: `model.test.js` (document/values/schema), `buttons.test.js`, `table.test.js` (tableSchema), `feed`/`details`/`tiles`/`files`/`ask*`/`checklist`/`choice`/`autocomplete`/`tags`/`scan` tests (their model files), `flow.test.js`, `remote.test.js` (canned replies for both fetch kinds), `abort.test.js` (every call passes `signal`; controllers via `react-test-renderer`: newer aborts older, unmount aborts), `native.test.js` (import graph of `./native`), `urlState.test.js` (MemoryRouter via `react-dom/server`), `cli.test.js`, `email.test.js` (email document, checks, HTML, host blocks, fillEmail), `emailRows.test.js` (table of rows: marker, fill after values, escaping, and N more, empty, text, emailValues), `slack.test.js` (Slack document, Block Kit, escaping, formats, time zones, only-when, sample paths), `emails.test.js` (createEmailApi, both fetch kinds, signal), `slacks.test.js` (createSlackApi, both fetch kinds, signal, test targets), `text.test.js` (text document, fill, formats, `useTextBuilder` rendered, `createTextApi`), `subtable.test.js` (a sub-table on a form shows its own form's names, not the host's), `addNew.test.js` (what `addNew`/`place` may say; a new one made by a screen or a creator is picked — options read again, an autocomplete's fill; via `react-test-renderer`), `dependent.test.js` (filterBy: the document's rules, narrowing, emptying, `?with=`, the entity spec; the hook via `react-test-renderer`), `guard.test.js` (the guard as Claude Code runs it: hook JSON on stdin, real files; `pages --check`), `caseStep.test.js` (a step that opens a record: `opensRecord` kept by `flows.js`, `useFlowRun` reads the record with a signal, again at every step, aborts on unmount).
- `npm run test:phone` — Playwright; also `test/emailBuilder.check.js` (the designer clicked through on the dev app: add, type, columns, {{ values, select in the frame, phone, save, test) `test/slackBuilder.check.js` (the Slack designer on the dev app: sample, {{ values, blocks, Each item, buttons, select, save), `test/textBuilder.check.js` (the text designer: sample, {{ values, preview, save, test target, 390px) and `test/email.check.js` (an email at 800/375/320px: no sideways scroll, columns stack, aligned, 16px text, 44px buttons); (`npx playwright install chromium-headless-shell` once); starts the `dev/` app and checks 360/390/430/1280px layouts. Run before releasing render changes.
