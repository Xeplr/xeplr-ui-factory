// ONE REQUEST PER PLACE, AND NONE FOR NOBODY.
//
// Workspace rule "No query runs that nobody needs": a request the screen no
// longer waits for is aborted, so the server sees the connection close and
// stops its query. A "place" is a key — a list, an autocomplete, a hover box.
// Starting a newer request in a place aborts the one before it there; closing
// the screen aborts them all. React-free: useRequestSlots is the hook.

export function createRequestSlots() {
  const slots = new Map()
  return {
    /** A signal for a new request in `key`; the one before it there is aborted. */
    start(key) {
      const before = slots.get(key)
      if (before) before.abort()
      const c = new AbortController()
      slots.set(key, c)
      return c.signal
    },
    /** The request in `key` answered: nothing left to abort there. */
    finish(key, signal) {
      const c = slots.get(key)
      if (c && c.signal === signal) slots.delete(key)
    },
    /** The screen went away: abort everything still asking. */
    abortAll() {
      slots.forEach((c) => c.abort())
      slots.clear()
    },
    get size() { return slots.size }
  }
}

/** A rejection that only says "you stopped me" — not an error to show. */
export function isAbortError(err) {
  return Boolean(err && err.name === 'AbortError')
}
