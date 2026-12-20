// WHAT IS KNOWN ABOUT A RECORD, ON A PHONE — the record's own line (title,
// pills, a second line), its journey, then each section as a box: its items
// with their pictures, its label / value rows (a phone number calls, a link
// opens), a recorded video (opened in the phone's own player). "More" asks
// for what the function keeps for when it is asked.
// Presentation only (useRecordDetails).
import { useState } from 'react'
import { Image, Linking, Pressable, ScrollView, Text, View } from 'react-native'
import { Btn, Pill, toneColor, GAP, RADIUS } from './parts.jsx'
import { useNativeTheme } from './theme.js'
import { NativeRunButton } from './NativeButtons.jsx'
import { rowButtonFor } from '../details.js'

export default function NativeDetails({ node, details, host }) {
  const t = useNativeTheme()
  // A row's button (rowButtons), while it is asked or pressed.
  const [running, setRunning] = useState(null)
  const p = node.props || {}
  if (!details) return null
  const rowKit = { node, panel: details.rowPanel || null, onRun: setRunning }
  const nothing = !details.loading && !details.error && !details.waiting && details.sections.length === 0
  if (nothing && !p.empty) return null
  return (
    <View style={{ marginBottom: GAP }}>
      {p.title ? <Text style={{ color: t.ink, fontSize: 18, fontWeight: '700', marginBottom: 8 }}>{p.title}</Text> : null}
      {details.error ? <Text style={{ color: t.danger }} accessibilityRole="alert">{details.error}</Text> : null}
      {details.loading && !details.sections.length ? <Text style={{ color: t.muted }}>Loading…</Text> : null}
      {nothing ? <Text style={{ color: t.muted }}>{p.empty}</Text> : null}
      <Sections sections={details.sections} host={host} kit={rowKit} />
      {details.canShowMore ? <Btn label={p.moreLabel || 'More'} small onPress={details.showMore} style={{ alignSelf: 'flex-start' }} /> : null}
      {details.more ? (
        <View style={{ marginTop: GAP }}>
          {details.more.loading ? <Text style={{ color: t.muted }}>Loading…</Text> : null}
          {details.more.error ? <Text style={{ color: t.danger }}>{details.more.error}</Text> : null}
          <Sections sections={details.more.sections} host={host} kit={rowKit} />
          {!details.more.loading ? <Btn label="Less" small onPress={details.hideMore} style={{ alignSelf: 'flex-start' }} /> : null}
        </View>
      ) : null}
      {running && details.rowPanel ? <NativeRunButton button={running.button} preset={running.values} panel={details.rowPanel} host={host} onClose={() => setRunning(null)} /> : null}
    </View>
  )
}

function Sections({ sections, host, kit }) {
  return sections.map((s, i) => (s.kind === 'header' ? <Header key={i} section={s} /> : s.kind === 'journey' ? <Journey key={i} section={s} /> : s.kind === 'video' ? <Video key={i} section={s} host={host} /> : <Box key={i} section={s} host={host} kit={kit} />))
}

function Header({ section: s }) {
  const t = useNativeTheme()
  return (
    <View style={{ marginBottom: GAP }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <Text style={{ color: t.ink, fontSize: 24, fontWeight: '800' }} accessibilityRole="header">{s.title}</Text>
        {s.badges.map((b, i) => <Pill key={i} text={b.text} tone={b.tone} />)}
      </View>
      {s.sub ? <Text style={{ color: t.muted, marginTop: 4 }}>{s.sub}</Text> : null}
      {s.aside ? <Text style={{ color: t.ink, fontWeight: '600', marginTop: 2 }}>{s.aside}</Text> : null}
    </View>
  )
}

/** The record's journey, across: each step, reached or not yet. Scrolls sideways on a narrow phone. */
function Journey({ section: s }) {
  const t = useNativeTheme()
  // With tabs (an order's trips): a tap on one shows its own steps.
  const [shown, setShown] = useState(s.tabs ? s.selected : 0)
  const tab = s.tabs ? s.tabs[Math.min(shown, s.tabs.length - 1)] : null
  const steps = tab ? tab.steps : Array.isArray(s.steps) ? s.steps : []
  return (
    <View style={{ marginBottom: GAP, backgroundColor: t.surface, borderRadius: RADIUS, borderWidth: 1, borderColor: t.border, paddingVertical: 10 }}>
      {s.title ? <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700', marginHorizontal: 12, marginBottom: 6 }}>{s.title.toUpperCase()}</Text> : null}
      {s.tabs && s.tabs.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 8, marginBottom: 8 }} accessibilityRole="radiogroup">
          {s.tabs.map((tb, i) => {
            const on = i === shown
            return (
              <Pressable key={i} onPress={() => setShown(i)} accessibilityRole="radio" accessibilityState={{ checked: on }}
                         style={{ minHeight: 44, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 10, borderWidth: 1, justifyContent: 'center',
                                  borderColor: on ? t.accent : t.border, backgroundColor: on ? t.accent : t.surface }}>
                <Text style={{ color: on ? t.accentInk : t.ink, fontWeight: '700', fontSize: 14 }}>{tb.label}</Text>
                {tb.sub ? <Text style={{ color: on ? t.accentInk : t.muted, fontSize: 12 }}>{tb.sub}</Text> : null}
              </Pressable>
            )
          })}
        </ScrollView>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 14 }}>
        {steps.map((st, i) => {
          const c = st.done ? toneColor(t, st.tone || 'success') : t.border
          return (
            <View key={i} style={{ alignItems: 'center', minWidth: 84 }} accessibilityLabel={`${st.label}: ${st.done ? st.at || 'done' : 'not yet'}`}>
              <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: st.done ? c : 'transparent', borderWidth: 2, borderColor: c }} />
              <Text style={{ color: t.ink, fontSize: 13, fontWeight: '600', marginTop: 4, textAlign: 'center' }}>{st.label}</Text>
              <Text style={{ color: t.muted, fontSize: 12, textAlign: 'center' }}>{st.done ? st.at || '' : 'Not yet'}</Text>
            </View>
          )
        })}
      </ScrollView>
    </View>
  )
}

/** Seconds as a player shows them: 1:05, or 1:02:05 past an hour. */
function clock(seconds) {
  const t = Math.max(0, Math.floor(Number(seconds) || 0))
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = String(t % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

// A RECORDED VIDEO, ON A PHONE — React Native has no player of its own and
// this package imports none, so the video opens in the phone's own player
// (or browser); its marks are listed, as the moments to look for.
function Video({ section: s, host }) {
  const t = useNativeTheme()
  const url = /^\//.test(s.src) && host && host.baseUrl ? host.baseUrl + s.src : s.src
  const playable = /^https?:\/\//i.test(url)
  return (
    <View style={{ marginBottom: GAP, backgroundColor: t.surface, borderRadius: RADIUS, borderWidth: 1, borderColor: t.border, padding: 12 }}>
      {s.title ? <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700', marginBottom: 8 }}>{String(s.title).toUpperCase()}</Text> : null}
      {playable
        ? <Btn label="Play the video" onPress={() => Linking.openURL(url)} style={{ alignSelf: 'flex-start' }} />
        : <Text style={{ color: t.muted }}>Open this on a computer to watch the video.</Text>}
      {(s.marks || []).map((m, j) => (
        <View key={j} style={{ flexDirection: 'row', gap: 10, paddingVertical: 4 }}>
          <Text style={{ color: t.accent, width: 64, fontSize: 14, fontWeight: '600' }}>{clock(m.at)}</Text>
          <Text style={{ flex: 1, color: t.ink, fontSize: 15 }}>{m.label}</Text>
        </View>
      ))}
    </View>
  )
}

function Box({ section: s, host, kit }) {
  const t = useNativeTheme()
  return (
    <View style={{ marginBottom: GAP, backgroundColor: t.surface, borderRadius: RADIUS, borderWidth: 1, borderColor: t.border, padding: 12 }}>
      {s.title ? <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700', marginBottom: 8 }}>{String(s.title).toUpperCase()}</Text> : null}
      {(s.items || []).map((it, j) => (
        <Pressable key={j} disabled={!it.href} onPress={() => it.href && Linking.openURL(it.href)} accessibilityRole={it.href ? 'link' : undefined}
                   style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          {it.src ? <Image source={{ uri: /^\//.test(it.src) && host && host.baseUrl ? host.baseUrl + it.src : it.src }} style={{ width: 52, height: 52, borderRadius: 8, backgroundColor: t.raised }} />
            : <View style={{ width: 52, height: 52, borderRadius: 8, backgroundColor: t.raised }} />}
          <View style={{ flex: 1 }}>
            {it.name ? <Text style={{ color: it.href ? t.accent : t.ink, fontWeight: '600' }}>{it.name}</Text> : null}
            {it.detail ? <Text style={{ color: t.muted, fontSize: 13 }}>{it.detail}</Text> : null}
          </View>
          {it.qty !== null && it.qty !== undefined ? <Text style={{ color: t.ink, fontWeight: '700' }}>× {it.qty}</Text> : null}
        </Pressable>
      ))}
      {(s.rows || []).map((r, j) => {
        // The button the row offers (rowButtons) at its end — Remove on a cost line.
        const offered = kit && kit.panel ? rowButtonFor(kit.node, r) : null
        const shown = offered && kit.panel.buttons.find((b) => b.id === offered.button.id)
        return (
          <View key={j} style={{ flexDirection: 'row', gap: 10, paddingVertical: 4, alignItems: shown ? 'center' : undefined }}>
            {r.label ? <Text style={{ color: t.muted, width: 112, fontSize: 14 }}>{r.label}</Text> : null}
            {r.href
              ? <Pressable style={{ flex: 1 }} onPress={() => Linking.openURL(r.href)} accessibilityRole="link"><Text style={{ color: t.accent, fontSize: 15 }}>{r.text}</Text></Pressable>
              : <Text style={{ flex: 1, color: toneColor(t, r.tone), fontSize: 15 }}>{r.text}</Text>}
            {shown ? <Btn label={shown.label} small disabled={shown.disabled || kit.panel.pressing === shown.id}
                          accessibilityLabel={`${shown.label}: ${[r.label, r.text].filter(Boolean).join(' — ')}`}
                          onPress={() => { kit.panel.clearNote(); kit.onRun({ button: { ...shown, ask: offered.button.ask }, values: offered.values }) }} /> : null}
          </View>
        )
      })}
    </View>
  )
}
