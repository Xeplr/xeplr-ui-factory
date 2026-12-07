// THE GUARD AN APP'S CLAUDE CODE RUNS BEFORE EVERY FILE IT WRITES.
//
// An app made by @xeplr/cli builds its UI from screen documents. A page drawn
// by hand is allowed, but only when the person agreed to it — and an agent
// deep in a long task forgets the rule it read at the start. So the app's
// .claude/settings.json runs `xeplr-factory guard` before each Write / Edit,
// and a change that draws UI by hand stops and asks the PERSON, not the agent.
//
// It asks (never refuses outright) when a change:
//   - creates a page or component in ui/src or mobile/src that does not use
//     @xeplr/ui-factory at all — a page written by hand;
//   - adds raw controls to such a file (<input>, <button>, <table>, a
//     hand-placed XeplrTable; TextInput, Pressable on the phone) — a form or
//     list drawn by hand instead of a screen;
//   - creates a stylesheet in ui/src or mobile/src;
//   - adds a web-only page to ui/pages.json.
// Everything else passes without a word.
//
// Pure: no file system. The CLI reads the hook's input and the files.

const WEB_CONTROLS = ['input', 'button', 'select', 'textarea', 'form', 'table', 'XeplrTable', 'XeplrChart']
const PHONE_CONTROLS = ['TextInput', 'Pressable', 'TouchableOpacity', 'TouchableHighlight', 'Switch', 'Button', 'FlatList']

const ASK_FIRST = 'The rule in this app: UI is built from screens with @xeplr/ui-factory (CLAUDE.md, "Create a new UI"); a page written by hand is web only and needs your yes. Approve only if you agreed to this.'

function count(text, tag) {
  const m = String(text || '').match(new RegExp(`<${tag}\\b`, 'g'))
  return m ? m.length : 0
}

function webOnlyPaths(text) {
  try {
    const inv = JSON.parse(text)
    return ((inv && inv.webOnly) || []).map((p) => p && p.path).filter(Boolean)
  } catch (_) {
    return null
  }
}

/**
 * What a change to one file needs.
 *   file    path from the app's root, "/" separators ("ui/src/pages/Orders.jsx")
 *   before  the file's text now, or null when it does not exist yet
 *   after   its text once the change is made
 * → { decision: 'allow' } or { decision: 'ask', reason }
 */
export function guardChange({ file, before, after }) {
  const f = String(file || '').replace(/\\/g, '/').replace(/^\.\//, '')
  const isNew = before === null || before === undefined

  if (f === 'ui/pages.json') {
    const was = isNew ? [] : webOnlyPaths(before)
    const now = webOnlyPaths(after)
    if (!was || !now) return { decision: 'allow' }   // not JSON yet: the pre-commit check says so
    const added = now.filter((p) => !was.includes(p))
    if (added.length) return { decision: 'ask', reason: `Adds a web-only page to ui/pages.json (${added.join(', ')}): drawn by hand, so it will not be in the phone app. ${ASK_FIRST}` }
    return { decision: 'allow' }
  }

  const area = /^ui\/src\//.test(f) ? 'web' : /^mobile\/src\//.test(f) ? 'phone' : null
  if (!area) return { decision: 'allow' }

  if (/\.css$/.test(f)) {
    if (isNew) return { decision: 'ask', reason: `Creates a stylesheet, ${f}. Screens take their look from the theme, so a new stylesheet usually means a page drawn by hand. ${ASK_FIRST}` }
    return { decision: 'allow' }
  }
  if (!/\.(jsx|tsx)$/.test(f)) return { decision: 'allow' }

  if (isNew && !/['"]@xeplr\/ui-factory(\/[^'"]*)?['"]/.test(after)) {
    return { decision: 'ask', reason: `Creates ${f}, which does not use @xeplr/ui-factory: a page written by hand. ${ASK_FIRST}` }
  }
  const added = (area === 'web' ? WEB_CONTROLS : PHONE_CONTROLS).filter((tag) => count(after, tag) > count(before, tag))
  if (added.length) {
    return { decision: 'ask', reason: `Adds ${added.map((t) => `<${t}>`).join(', ')} to ${f}: controls drawn by hand instead of a screen's. ${ASK_FIRST}` }
  }
  return { decision: 'allow' }
}

/**
 * The file's text after a Claude Code Write / Edit / MultiEdit, from the
 * hook's tool_input and the text before (null when new). null when the tool
 * does not change a file this guard understands.
 */
export function textAfter(toolName, input, before) {
  const replace = (text, e) => {
    if (typeof e.old_string !== 'string' || typeof e.new_string !== 'string') return text
    return e.replace_all ? text.split(e.old_string).join(e.new_string) : text.replace(e.old_string, () => e.new_string)
  }
  if (toolName === 'Write') return typeof input.content === 'string' ? input.content : null
  if (toolName === 'Edit') return replace(before || '', input)
  if (toolName === 'MultiEdit') return (input.edits || []).reduce(replace, before || '')
  return null
}

/** The hook's answer: Claude Code's PreToolUse output, or null to say nothing. */
export function hookOutput(result) {
  if (!result || result.decision !== 'ask') return null
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: result.reason } }
}
