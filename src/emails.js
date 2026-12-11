// THE EMAIL TEMPLATES a host keeps — @xeplr/email's template routes, as
// mounted by the host (a CLI app serves them under /api/workflow, from
// @xeplr/workflow-api). Pure: no React. `fetch` is the host's — usually
// authFetch from @xeplr/ui-account, which carries the sign-in and company.
//
// A template is saved as its DESIGN (the xeplr-email document); the server
// checks it with the same rules as the designer (validateEmail) and makes
// its subject, HTML and variables from it.
//
// Every call takes an optional `signal` (its last argument, `{ signal }`),
// passed to fetch only when given — so a page that is left stops its request.

import { jsonCaller, signalOf } from './jsonApi.js'

/**
 * @param fetch  window.fetch (a Response) or authFetch (the parsed body)
 * @param base   where the routes are mounted, e.g. '/api/workflow'
 */
export function createEmailApi({ fetch: doFetch, base = '' } = {}) {
  if (typeof doFetch !== 'function') throw new Error('createEmailApi: pass { fetch } — usually authFetch from @xeplr/ui-account')

  const call = jsonCaller(doFetch, `${base}/email-templates`)
  const rows = (json) => (json && Array.isArray(json.dataArray) ? json.dataArray : Array.isArray(json) ? json : [])

  return {
    /** Every template: [{ id, name, description, subject, designed, variables }]. */
    async listEmails(opts) { return rows(await call('GET', '', undefined, signalOf(opts))) },

    /** One by name: { id, name, subject, document?, variables }, or null when there is none. */
    async loadEmail(name, opts) {
      try {
        return rows(await call('GET', `/${encodeURIComponent(name)}`, undefined, signalOf(opts)))[0] || null
      } catch (err) {
        if (err.status === 404) return null
        throw err
      }
    },

    /**
     * Save a design: { id?, name, document, description? } → { id, warnings }.
     * Refused (400) with `err.errors` — the designer's own [{ path, message }].
     */
    async saveEmail(entry, opts) {
      const json = await call('POST', '/save', entry, signalOf(opts))
      return { id: ((json && json.updatedIds) || [])[0] || entry.id || null, warnings: (json && json.warnings) || [] }
    },

    /** Tracked sends of one, for the company: { sent, opened, clicked, unsubscribed }. */
    async emailTotals(name, opts) { return rows(await call('GET', `/${encodeURIComponent(name)}/sends`, undefined, signalOf(opts)))[0] || null }
  }
}
