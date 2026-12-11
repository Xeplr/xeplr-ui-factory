// ONE JSON REQUEST to a host's routes, for the API clients here
// (createEmailApi, createSlackApi). Pure: no React.
//
// `fetch` is the host's: window.fetch (a Response) or authFetch from
// @xeplr/ui-account (the parsed body; it throws { status, body } on a
// refusal). Both come back as the JSON, and a refusal as an Error carrying
// `status`, `code`, `errors` and `field` from the server's answer.
//
// `signal` is passed to fetch only when given — so a page that is left stops
// its request.

/**
 * @param doFetch  the host's fetch
 * @param base     where the routes are mounted, e.g. '/api/factory/slack'
 * @returns call(method, path, body?, signal?) → the JSON
 */
export function jsonCaller(doFetch, base) {
  function failure(method, path, status, json, fallback) {
    const err = new Error((json && json.message) || fallback || `${method} ${base}${path} failed (${status})`)
    err.status = status
    err.code = json && json.code
    err.errors = json && json.errors
    if (json && json.field) err.field = json.field
    return err
  }

  return async function call(method, path, body, signal) {
    const init = {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    }
    if (signal) init.signal = signal
    let res
    try {
      res = await doFetch(`${base}${path}`, init)
    } catch (err) {
      if (err && err.body !== undefined && err.status) throw failure(method, path, err.status, err.body, err.message)
      throw err
    }
    if (res && typeof res.json === 'function' && typeof res.ok === 'boolean') {
      let json = null
      try { json = await res.json() } catch (_) { /* not JSON — reported below */ }
      if (!res.ok) throw failure(method, path, res.status, json)
      return json
    }
    return res
  }
}

/** The `signal` of a call's last argument, `{ signal }`. */
export const signalOf = (o) => (o && o.signal) || undefined
