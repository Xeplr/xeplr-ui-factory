// ui/pages.json — the page inventory the apps' pre-commit checks
// (`xeplr-factory pages --check`): what it may say, and which warnings it gives.
// A page a PACKAGE declares (its <Route> made by registerJobsUI().routes, in no
// routes file) is kept when it names the package with `declaredBy`.
//
// Plain script: prints its checks, exits non-zero on failure. No framework.
import { checkInventory, pageWarnings, routesIn } from '../src/pagesInventory.js'

const results = []
const check = (name, ok, extra) => { results.push([name, ok]); console.log((ok ? '  ok   ' : '  FAIL ') + name + (ok || extra === undefined ? '' : ' — ' + JSON.stringify(extra))) }

const app = `<Routes>
  <Route path="/home" element={<Home />} />
  <Route path="/monitor" element={<MonitorPage api={api} />} />
  <Route path="/" element={<Navigate to="/home" />} />
  <Route path="*" element={<NotFound />} />
  {jobsUI.routes}
</Routes>`
const routes = routesIn(app)
check('routes are read from <Route path>; redirects and * are not pages', JSON.stringify(routes) === '["/home","/monitor"]', routes)

const inv = {
  routes: ['src/App.jsx'],
  webOnly: [
    { path: '/home', menu: 'Home', reason: 'hand-written' },
    { path: '/monitor', menu: 'Monitor', reason: 'hand-written' },
    { path: '/jobs', menu: 'Jobs', reason: "@xeplr/ui-jobs' own pages", declaredBy: '@xeplr/ui-jobs registerJobsUI' }
  ]
}
const kinds = (w) => w.filter((x) => x.kind !== 'webOnly').map((x) => x.kind + ' ' + x.path)
check('a page a package declares is not gone', kinds(pageWarnings(inv, routes)).length === 0, kinds(pageWarnings(inv, routes)))

const without = { ...inv, webOnly: inv.webOnly.map((p) => p.path === '/jobs' ? { path: p.path, menu: p.menu, reason: p.reason } : p) }
const gone = pageWarnings(without, routes).filter((w) => w.kind === 'gone')
check('without declaredBy the same entry reads as gone, and says how to keep it', gone.length === 1 && gone[0].path === '/jobs' && /declaredBy/.test(gone[0].message), gone)

check('declaredBy must name something', checkInventory({ ...inv, webOnly: [{ path: '/jobs', reason: 'x', declaredBy: ' ' }] }).some((e) => e.path === 'webOnly[0].declaredBy'))
check('a route nobody listed is still reported', kinds(pageWarnings({ routes: ['src/App.jsx'], webOnly: [{ path: '/home', reason: 'x' }] }, routes)).join() === 'unlisted /monitor')

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length ? 1 : 0)
