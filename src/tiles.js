// TILES — a grid of large tiles, each a place in the app to go to: a Home
// page's way to everything ("Orders", "Movements", "Places").
//
//   { "type": "tiles", "props": { "title": "Go to", "exclude": ["Home"] } }
//
// WHAT the tiles are is the APP's, never the document's: who may open what is
// decided by the app's menu (per person), so the host hands it in —
//   <FactoryScreen menu={[{ key, label, icon?, path?, description?, group?, actions?, next? }]} onNavigate={(item) => …} />
// Tiles with a `group` are drawn together under its heading (tileGroups).
// A tile may also carry the app's quick ways in — `actions: [{ label, path }]`
// ("＋ New webhook" → the form for one) — and `next: true`, outlined as the
// step to do next on a setup page.
// — in the menu's order. The document only says where the tiles go, their
// title, and which keys to leave out (the page itself: Home on Home).
//
// Pure: no React. The views are designs/TilesView.jsx and native/NativeTiles.jsx.

/** Most tiles one control shows. */
export const MAX_TILES = 60
/** Most quick ways in on one tile. */
export const MAX_TILE_ACTIONS = 3

const text = (v) => (v === undefined || v === null ? '' : String(v))

/**
 * The tiles to draw from the host's menu: each with a key and a label (the
 * key when it has none), without the ones `exclude` names, at most MAX_TILES,
 * each key once.
 */
export function tilesOf(menu, exclude) {
  const skip = new Set((Array.isArray(exclude) ? exclude : []).map(text))
  const seen = new Set()
  const out = []
  ;(Array.isArray(menu) ? menu : []).forEach((m) => {
    if (out.length >= MAX_TILES || !m || typeof m !== 'object') return
    const key = text(m.key).trim()
    if (!key || skip.has(key) || seen.has(key)) return
    seen.add(key)
    const tile = { key, label: text(m.label).trim() || key }
    if (m.icon !== undefined && m.icon !== null) tile.icon = m.icon
    if (text(m.path).trim()) tile.path = text(m.path).trim()
    if (text(m.description).trim()) tile.description = text(m.description).trim()
    const actions = (Array.isArray(m.actions) ? m.actions : [])
      .filter((a) => a && text(a.label).trim() && text(a.path).trim())
      .slice(0, MAX_TILE_ACTIONS)
      .map((a, i) => ({ key: key + ':' + i, label: text(a.label).trim(), path: text(a.path).trim() }))
    if (actions.length) tile.actions = actions
    if (m.next === true) tile.next = true
    if (text(m.group).trim()) tile.group = text(m.group).trim()
    out.push(tile)
  })
  return out
}

/**
 * The tiles in their GROUPS — a menu item's `group` ("Hiring", "Settings"):
 * [{ group, tiles }], groups in the order their first tile comes, each
 * group's tiles in the menu's order, the ungrouped first (group ''). One
 * group of all of them when no tile has one — drawn with no heading.
 */
export function tileGroups(tiles) {
  const order = []
  const by = new Map()
  ;(Array.isArray(tiles) ? tiles : []).forEach((t) => {
    const g = t.group || ''
    if (!by.has(g)) { by.set(g, []); order.push(g) }
    by.get(g).push(t)
  })
  order.sort((a, b) => (a === '' ? -1 : b === '' ? 1 : 0))
  return order.map((g) => ({ group: g, tiles: by.get(g) }))
}
