// Where a {{values}} list opens (ValueText): fixed to the window, so a popup
// the box sits in never cuts it off — under the box, or above it when the
// room below is too little; as tall as its room allows, at most MAX.

const MAX = 360
const MIN = 160
const GAP = 4
const EDGE = 8

/** The list's style for a box at `rect` in a window `height` tall. */
export function valueListPlace(rect, height) {
  const below = height - rect.bottom - GAP - EDGE
  const above = rect.top - GAP - EDGE
  const up = below < MIN && above > below
  const room = Math.max(MIN, Math.min(MAX, up ? above : below))
  const place = { position: 'fixed', left: Math.round(rect.left), width: Math.round(rect.width), right: 'auto', maxHeight: Math.round(room), zIndex: 1000, margin: 0 }
  if (up) { place.bottom = Math.round(height - rect.top + GAP); place.top = 'auto' } else place.top = Math.round(rect.bottom + GAP)
  return place
}
