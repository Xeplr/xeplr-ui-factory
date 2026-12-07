// `xeplr-factory guard` as Claude Code runs it: the hook's JSON on stdin, the
// app's real files on disk, the answer on stdout. Silent = the change goes
// ahead; a PreToolUse "ask" = the person decides.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const bin = path.join(here, '..', 'bin', 'xeplr-factory.js')
const app = mkdtempSync(path.join(tmpdir(), 'xf-guard-'))
mkdirSync(path.join(app, 'ui', 'src', 'pages'), { recursive: true })
mkdirSync(path.join(app, 'mobile', 'src', 'app'), { recursive: true })
mkdirSync(path.join(app, 'api', 'screens'), { recursive: true })

const results = []
const check = (name, cond) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name) }
const run = (args, input, env = {}) => spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8', input, env: { ...process.env, CLAUDE_PROJECT_DIR: app, ...env } })
const guard = (tool_name, tool_input) => {
  const r = run(['guard'], JSON.stringify({ hook_event_name: 'PreToolUse', cwd: app, tool_name, tool_input }))
  if (r.status !== 0) return { error: r.stderr }
  return r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput : null
}
const asks = (out) => !!out && out.permissionDecision === 'ask' && out.hookEventName === 'PreToolUse'
const at = (...p) => path.join(app, ...p)

// A screen page, exactly as `xeplr-factory screens` writes it.
run(['screens', path.join(here, '..', 'examples', 'employee.entity.json'), '-o', at('gen')])
const screenPage = readFileSync(at('gen', 'EmployeeList.jsx'), 'utf8')

console.log('\nnew pages')
check('a screen page (made by `screens`) goes ahead without a word', guard('Write', { file_path: at('ui', 'src', 'pages', 'Employees.jsx'), content: screenPage }) === null)
const hand = guard('Write', { file_path: at('ui', 'src', 'pages', 'Orders.jsx'), content: 'export default function Orders() { return <table><tbody /></table> }\n' })
check('a page that does not use @xeplr/ui-factory asks the person', asks(hand))
check('...and says which file, and why', /ui\/src\/pages\/Orders\.jsx/.test(hand.permissionDecisionReason) && /written by hand/.test(hand.permissionDecisionReason) && /your yes/.test(hand.permissionDecisionReason))
check('a relative path from the app root is the same file', asks(guard('Write', { file_path: 'ui/src/pages/Orders.jsx', content: 'export default () => <div/>\n' })))
check('a new phone page without the factory asks', asks(guard('Write', { file_path: at('mobile', 'src', 'app', 'orders.jsx'), content: "import { View } from 'react-native'\nexport default () => <View />\n" })))
check('a phone page on @xeplr/ui-factory/native goes ahead', guard('Write', { file_path: at('mobile', 'src', 'app', 'orders.jsx'), content: "import { NativeFormRecords } from '@xeplr/ui-factory/native'\nexport default () => <NativeFormRecords form=\"order\" />\n" }) === null)
check('a new stylesheet asks', asks(guard('Write', { file_path: at('ui', 'src', 'orders.css'), content: '.x { color: red }\n' })))
check('plain wiring (ui/src/api/*.js) goes ahead', guard('Write', { file_path: at('ui', 'src', 'api', 'orders.js'), content: 'export const x = 1\n' }) === null)
check('the server side is not its business', guard('Write', { file_path: at('api', 'screens', 'order.functions.js'), content: '<table>' }) === null)
check('a file outside the app is not its business', guard('Write', { file_path: path.join(tmpdir(), 'elsewhere', 'x.jsx'), content: '<table/>' }) === null)

console.log('\nedits to pages that exist')
writeFileSync(at('ui', 'src', 'pages', 'Tasks.jsx'), screenPage)
check('an edit that keeps it a screen page goes ahead', guard('Edit', { file_path: at('ui', 'src', 'pages', 'Tasks.jsx'), old_string: 'export default', new_string: '// the list\nexport default' }) === null)
const input = guard('Edit', { file_path: at('ui', 'src', 'pages', 'Tasks.jsx'), old_string: 'export default', new_string: 'const Search = () => <input placeholder="Search" />\nexport default' })
check('an edit that adds an <input> asks', asks(input) && /<input>/.test(input.permissionDecisionReason))
check('MultiEdit is read the same way', asks(guard('MultiEdit', { file_path: at('ui', 'src', 'pages', 'Tasks.jsx'), edits: [{ old_string: 'export default', new_string: 'const B = () => <button>Go</button>\nexport default' }] })))
check('a hand-placed XeplrTable asks', asks(guard('Edit', { file_path: at('ui', 'src', 'pages', 'Tasks.jsx'), old_string: 'export default', new_string: 'const T = () => <XeplrTable rows={[]} />\nexport default' })))
writeFileSync(at('ui', 'src', 'pages', 'Home.jsx'), "export default () => <form><input /></form>\n")
check('controls already there do not ask again (only what the change adds)', guard('Edit', { file_path: at('ui', 'src', 'pages', 'Home.jsx'), old_string: '<input />', new_string: '<input name="q" />' }) === null)
writeFileSync(at('mobile', 'src', 'app', 'index.jsx'), "import { NativeMenu } from '@xeplr/ui-factory/native'\nexport default () => <NativeMenu />\n")
check('a TextInput added on the phone asks', asks(guard('Edit', { file_path: at('mobile', 'src', 'app', 'index.jsx'), old_string: 'export default', new_string: 'const S = () => <TextInput />\nexport default' })))
writeFileSync(at('ui', 'src', 'index.css'), '.a {}\n')
check('editing a stylesheet that exists goes ahead', guard('Edit', { file_path: at('ui', 'src', 'index.css'), old_string: '.a {}', new_string: '.a { margin: 0 }' }) === null)

console.log('\nui/pages.json')
writeFileSync(at('ui', 'pages.json'), JSON.stringify({ documents: [{ path: '/tasks' }], webOnly: [{ path: '/home', reason: 'starter' }] }, null, 2))
const before = readFileSync(at('ui', 'pages.json'), 'utf8')
const web = guard('Write', { file_path: at('ui', 'pages.json'), content: JSON.stringify({ documents: [{ path: '/tasks' }], webOnly: [{ path: '/home', reason: 'starter' }, { path: '/orders', reason: 'cards' }] }) })
check('adding a web-only page asks, naming it', asks(web) && /\/orders/.test(web.permissionDecisionReason) && !/\/home/.test(web.permissionDecisionReason))
check('adding a documents page goes ahead', guard('Edit', { file_path: at('ui', 'pages.json'), old_string: '"path": "/tasks"', new_string: '"path": "/tasks"\n    }, {\n      "path": "/orders"' }) === null)
check('rewording a reason goes ahead', guard('Edit', { file_path: at('ui', 'pages.json'), old_string: '"starter"', new_string: '"the starter page"' }) === null)
check('the guard never writes the file itself', readFileSync(at('ui', 'pages.json'), 'utf8') === before)

console.log('\nwhat it never does')
check('a tool that is not a file change: silent', guard('Bash', { command: 'ls' }) === null)
const bad = run(['guard'], 'not json')
check('input that is not JSON: an error on stderr, exit 1 (Claude Code shows it, does not block)', bad.status === 1 && /not JSON/.test(bad.stderr))

console.log('\npages --check: blocks what nobody accounted for, not an agreed web-only page')
{
  const ui = at('ui')
  writeFileSync(path.join(ui, 'src', 'App.jsx'), '<Route path="/tasks" element={<Tasks />} />\n<Route path="/home" element={<Home />} />\n')
  check('listed pages, one web only with its reason: exit 0', run(['pages', ui, '--check']).status === 0)
  writeFileSync(path.join(ui, 'src', 'App.jsx'), '<Route path="/tasks" element={<Tasks />} />\n<Route path="/home" element={<Home />} />\n<Route path="/orders" element={<Orders />} />\n')
  const r = run(['pages', ui, '--check'])
  check('a route nobody listed: exit 1, saying what to do', r.status === 1 && /\/orders is not in pages\.json/.test(r.stderr) && /refused/.test(r.stderr))
  writeFileSync(path.join(ui, 'pages.json'), JSON.stringify({ documents: [{ path: '/tasks' }, { path: '/orders' }], webOnly: [{ path: '/home' }] }))
  check('a web-only page with no reason: exit 1', run(['pages', ui, '--check']).status === 1)
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
