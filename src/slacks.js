// THE MESSAGE DESIGNS a host keeps (Slack, text), and what a designer asks it
// for — the host's routes — @xeplr/factory's /factory/<kind>/… (slack 3.5,
// text 3.6), mounted where the host says, e.g. /api/factory/slack or
// /api/factory/text. One client for every kind: the routes are the same. Pure: no React. `fetch` is the host's — usually authFetch from
// @xeplr/ui-account.
//
//   GET  /designs/:id   { id, name, document }
//   POST /designs       { document } → the saved design (a new id)
//   PUT  /designs/:id   { document } → the saved design
//   GET  /calls         { samples: [{ id, label, payload }] } — what senders posted
//   GET  /channels      { channels: [{ name, channelId, connectionId, connectionLabel, isPrivate }], problems }
//   POST /test          { document, payload, connectionId, channelId } → { ok, channel, ts }
//
// A design is checked on the server with the designer's own rules
// (validateSlack, validateText); a refusal comes back as an Error with `errors`.
// Every call takes an optional `signal` (its last argument, `{ signal }`).

import { jsonCaller, signalOf } from './jsonApi.js'

/**
 * @param fetch  window.fetch (a Response) or authFetch (the parsed body)
 * @param base   where the routes are mounted, e.g. '/api/factory/slack'
 */
export function createDesignApi({ fetch: doFetch, base = '' } = {}) {
  if (typeof doFetch !== 'function') throw new Error('createDesignApi: pass { fetch } — usually authFetch from @xeplr/ui-account')
  const call = jsonCaller(doFetch, base)

  return {
    /** One design: { id, name, document }, or null when there is none. */
    async loadDesign(id, opts) {
      try {
        return await call('GET', `/designs/${encodeURIComponent(id)}`, undefined, signalOf(opts))
      } catch (err) {
        if (err.status === 404) return null
        throw err
      }
    },

    /** Save a design: { id?, document } → { id, name, document }. No id: a new one. */
    async saveDesign({ id, document }, opts) {
      return id
        ? call('PUT', `/designs/${encodeURIComponent(id)}`, { document }, signalOf(opts))
        : call('POST', '/designs', { document }, signalOf(opts))
    },

    /** What senders really posted, newest first: [{ id, label, payload }]. */
    async samples(opts) {
      const json = await call('GET', '/calls', undefined, signalOf(opts))
      return (json && Array.isArray(json.samples)) ? json.samples : []
    },

    /** Channels the host's Slack bots can post in. */
    async channels(opts) {
      const json = await call('GET', '/channels', undefined, signalOf(opts))
      return { channels: (json && json.channels) || [], problems: (json && json.problems) || [] }
    },

    /** Post `document`, filled with `payload`, to one channel of one bot. */
    async sendTest({ document, payload, connectionId, channelId }, opts) {
      return call('POST', '/test', { document, payload, connectionId, channelId }, signalOf(opts))
    }
  }
}

/** The Slack designer's routes: createDesignApi, base e.g. '/api/factory/slack'. */
export function createSlackApi(opts) { return createDesignApi(opts) }

/** The text designer's routes: createDesignApi, base e.g. '/api/factory/text'. */
export function createTextApi(opts) { return createDesignApi(opts) }

/** A channel as the designer's "where the test goes" offers it. */
// A webhook posts to its own channel, so it is one choice named by its
// connection ("Ops alerts (webhook)"); a bot's channel reads "#name · Bot".
export function testTargetsOf(channels) {
  return (channels || []).map((c) => ({
    id: `${c.connectionId}:${c.channelId}`,
    label: c.viaWebhook
      ? `${c.connectionLabel || c.name} (webhook)`
      : `#${c.name}${c.connectionLabel ? ` · ${c.connectionLabel}` : ''}`,
    connectionId: c.connectionId,
    channelId: c.channelId
  }))
}
