// Where a {{values}} list opens: under the box, above it with no room below,
// never taller than its room or 360px.
//
// Plain script: prints its checks, exits non-zero on failure. No framework.
import { valueListPlace } from '../src/valueList.js'

const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }

const box = { top: 200, bottom: 240, left: 100.4, width: 500 }
const under = valueListPlace(box, 900)
check('under the box, fixed to the window, its width', under.position === 'fixed' && under.top === 244 && under.left === 100 && under.width === 500, JSON.stringify(under))
check('…as tall as 360 when there is room', under.maxHeight === 360)
const low = valueListPlace({ top: 700, bottom: 740, left: 0, width: 300 }, 800)
check('no room below: above the box', low.bottom === 104 && low.top === 'auto', JSON.stringify(low))
check('…as tall as the room above allows, at most 360', low.maxHeight === 360)
const tight = valueListPlace({ top: 300, bottom: 340, left: 0, width: 300 }, 560)
check('some room below: stays under, as tall as that room', tight.top === 344 && tight.maxHeight === 208, JSON.stringify(tight))
const tiny = valueListPlace({ top: 20, bottom: 60, left: 0, width: 300 }, 120)
check('no room anywhere: still 160 tall', tiny.maxHeight === 160)

const failed = results.filter(([, ok]) => !ok)
console.log(failed.length ? `\n${failed.length} FAILED` : `\nall ${results.length} passed`)
process.exit(failed.length ? 1 : 0)
