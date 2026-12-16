// MENU TILES on the web (tiles.js): a grid of large tiles, each a place in the
// app — its icon, its name, a line under it when the app gives one. A tile is
// a link when it has a path (opens in a new tab with the usual keys), and a
// press is the app's (onNavigate). Its quick ways in (`actions`) are links
// under it; the next step (`next`) is outlined. In the designer: three sample tiles.
import { boxStyle, fieldStyle } from './styles.js'
import { tileGroups } from '../tiles.js'

export default function TilesView({ node, design, tiles }) {
  const p = node.props || {}
  const style = { ...fieldStyle(p.style), ...boxStyle(p.style) }
  if (design) {
    return (
      <div className="xeplr-factory-tiles xeplr-factory-tiles--design" style={style}>
        {p.title ? <div className="xeplr-factory-tiles-title">{p.title}</div> : null}
        <div className="xeplr-factory-tiles-grid">
          {['Orders', 'Movements', 'Places'].map((t) => <span key={t} className="xeplr-factory-tile"><span className="xeplr-factory-tile-label">{t}</span></span>)}
        </div>
        <span className="xeplr-factory-hint">The app's menu — each person sees what they may open</span>
      </div>
    )
  }
  const items = (tiles && tiles.items) || []
  if (!items.length) return null
  const open = tiles && tiles.open
  // Tiles with a group are drawn together under its heading; none: one grid.
  const groups = tileGroups(items)
  return (
    <nav className="xeplr-factory-tiles" style={style} aria-label={p.title || 'Go to'}>
      {p.title ? <div className="xeplr-factory-tiles-title">{p.title}</div> : null}
      {groups.map((g) => (
        <section key={g.group || '_'} className="xeplr-factory-tiles-group" aria-label={g.group || undefined}>
          {g.group && groups.length > 1 ? <h2 className="xeplr-factory-tiles-group-title">{g.group}</h2> : null}
          <div className="xeplr-factory-tiles-grid">
            {g.tiles.map((t) => {
              const body = (
                <>
                  {t.icon ? <span className="xeplr-factory-tile-icon" aria-hidden="true">{t.icon}</span> : null}
                  <span className="xeplr-factory-tile-label">{t.label}</span>
                  {t.description ? <span className="xeplr-factory-tile-sub">{t.description}</span> : null}
                </>
              )
              // A real link when there is a path — ctrl/⌘-click and middle-click open a tab;
              // a plain click is the app's own navigation.
              const go = (e, item) => { if (!open || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); open(item) }
              // With quick ways in ("＋ New webhook"): the tile is a card holding
              // two kinds of link — never a link inside a link.
              if (t.actions && t.actions.length) {
                return (
                  <div key={t.key} className={'xeplr-factory-tile xeplr-factory-tile--card' + (t.next ? ' is-next' : '')}>
                    {t.path ? <a className="xeplr-factory-tile-main" href={t.path} onClick={(e) => go(e, t)}>{body}</a> : <div className="xeplr-factory-tile-main">{body}</div>}
                    <div className="xeplr-factory-tile-actions">
                      {t.actions.map((a) => (
                        <a key={a.key} className="xeplr-factory-tile-action" href={a.path} onClick={(e) => go(e, { ...t, path: a.path, action: a })}>{a.label}</a>
                      ))}
                    </div>
                  </div>
                )
              }
              return t.path
                ? <a key={t.key} className={'xeplr-factory-tile' + (t.next ? ' is-next' : '')} href={t.path} onClick={(e) => go(e, t)}>{body}</a>
                : <button key={t.key} type="button" className={'xeplr-factory-tile' + (t.next ? ' is-next' : '')} onClick={() => open && open(t)} disabled={!open}>{body}</button>
            })}
          </div>
        </section>
      ))}
    </nav>
  )
}
