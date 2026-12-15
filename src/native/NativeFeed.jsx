// A RECORD'S COMMENTS AND HISTORY, ON A PHONE — comments as full rows (round
// initials, name, badge, when, what was said, its picture or file), the
// record's history as quiet lines between them, "Comments only", and the box
// a comment is written in (with Camera / Choose for a file). A comment can
// become a task ("Convert to task"); once it has, it says which. A card (a
// decision, an approval) is drawn as a box with its ticks and buttons. A
// picture opens full screen; any other file goes to the app's `host.openFile`
// (a PDF in the phone's viewer), when the app gives one.
// Presentation only (useFeeds).
import { useState } from 'react'
import { Image, Modal, Pressable, Switch, Text, TextInput, View } from 'react-native'
import { Btn, Pill, styles, GAP, RADIUS } from './parts.jsx'
import { useStoredPicture } from './inputs.jsx'
import { toneOf, useNativeTheme } from './theme.js'
import { initials } from '../feed.js'
import { fileLabel } from '../values.js'
import { NativeRunButton } from './NativeButtons.jsx'

export default function NativeFeed({ node, feed, host }) {
  const t = useNativeTheme()
  const p = node.props || {}
  // A comment's own button (the feed's entryButtons), while it is asked or pressed; the comment last pressed on.
  const [running, setRunning] = useState(null)
  const [ranOn, setRanOn] = useState(null)
  if (!feed) return null
  const compose = feed.compose && p.order !== 'oldest' ? <Compose compose={feed.compose} host={host} /> : null
  return (
    <View style={{ marginBottom: GAP }}>
      {p.title || (p.eventsSwitch && feed.hasEvents) ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
          <Text style={{ color: t.ink, fontSize: 18, fontWeight: '700', flex: 1 }}>{p.title || ''}</Text>
          {p.eventsSwitch && feed.hasEvents ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ color: t.muted, fontSize: 13 }}>Comments only</Text>
              <Switch value={feed.commentsOnly} onValueChange={feed.setCommentsOnly} accessibilityLabel="Comments only" />
            </View>
          ) : null}
        </View>
      ) : null}
      {compose}
      {feed.waiting ? <Text style={{ color: t.muted }}>Save first — comments belong to a saved record.</Text> : null}
      {feed.error ? <Text style={{ color: t.danger }} accessibilityRole="alert">{feed.error}</Text> : null}
      {feed.loading && !feed.entries.length ? <Text style={{ color: t.muted }}>Loading…</Text> : null}
      {!feed.waiting && !feed.error && !feed.loading && !feed.entries.length ? <Text style={{ color: t.muted, paddingVertical: 8 }}>{p.empty || 'Nothing here yet.'}</Text> : null}
      {feed.entries.map((e) => (e.kind === 'event'
        ? <EventRow key={e.id} entry={e} />
        : <CommentRow key={e.id} entry={e} readFile={feed.readFile} convert={feed.convert} host={host}
            panel={feed.entryPanel ? feed.entryPanel(e) : null} ranHere={ranOn === e.id}
            onRun={(button, panel) => { setRanOn(e.id); setRunning({ button, panel }) }} />))}
      {feed.compose && p.order === 'oldest' ? <Compose compose={feed.compose} host={host} /> : null}
      {running ? <NativeRunButton button={running.button} panel={running.panel} host={host} onClose={() => setRunning(null)} /> : null}
    </View>
  )
}

const CARD_TONE = { ok: 'success', no: 'danger', wait: 'accent', old: 'muted' }

function CommentRow({ entry, readFile, convert, panel, ranHere, onRun, host }) {
  const t = useNativeTheme()
  const name = entry.author ? entry.author.name : ''
  const note = ranHere && panel && panel.note && panel.buttons.some((b) => b.id === panel.note.button) ? panel.note : null
  if (entry.card) {
    const c = entry.card
    const tone = toneOf(t, CARD_TONE[c.tone] || 'accent')
    return (
      <View style={{ marginVertical: 6, padding: 12, borderRadius: RADIUS, borderWidth: 1, borderColor: t.border, borderLeftWidth: 4, borderLeftColor: tone.fg, opacity: c.tone === 'old' ? 0.6 : 1 }}>
        {c.title ? <Text style={{ color: t.ink, fontWeight: '700' }}>{c.title}</Text> : null}
        <Text style={{ color: t.muted, fontSize: 12 }}>{[name, entry.author && entry.author.badge, entry.at].filter(Boolean).join(' · ')}</Text>
        {entry.sub ? <Text style={{ color: t.muted, fontSize: 13 }}>{entry.sub}</Text> : null}
        {entry.text ? <Text style={{ color: t.ink, fontSize: 16, marginTop: 4 }} selectable>{entry.text}</Text> : null}
        {entry.files.map((f) => <Attachment key={f.path} file={f} readFile={readFile} host={host} />)}
        {c.ticks.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 6 }}>
            {c.ticks.map((k, i) => <Text key={i} style={{ color: k.done ? toneOf(t, 'success').fg : t.muted, fontSize: 13 }}>{k.done ? '✓' : '○'} {k.label}</Text>)}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {panel ? panel.buttons.map((b) => (
            <Btn key={b.id} label={panel.pressing === b.id ? `${b.label}…` : b.label} variant={b.variant === 'primary' ? 'primary' : undefined}
              disabled={b.disabled || panel.pressing === b.id} onPress={() => onRun(b, panel)} style={{ marginTop: 10 }} />
          )) : null}
        </View>
        {note ? <Text style={{ color: note.kind === 'error' ? t.danger : t.muted, fontSize: 13, marginTop: 4 }}>{note.text}</Text> : null}
      </View>
    )
  }
  return (
    <View style={{ flexDirection: 'row', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: t.border }}>
      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: toneOf(t, 'accent').bg, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: toneOf(t, 'accent').fg, fontWeight: '700', fontSize: 13 }}>{initials(name)}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
          {name ? <Text style={{ color: t.ink, fontWeight: '700' }}>{name}</Text> : null}
          {entry.author && entry.author.badge ? <Pill text={entry.author.badge} tone="muted" /> : null}
          {entry.at ? <Text style={{ color: t.muted, fontSize: 12 }}>{entry.at}</Text> : null}
        </View>
        {entry.sub ? <Text style={{ color: t.muted, fontSize: 13 }}>{entry.sub}</Text> : null}
        {entry.text ? <Text style={{ color: t.ink, fontSize: 15, marginTop: 2 }} selectable>{entry.text}</Text> : null}
        {entry.files.map((f) => <Attachment key={f.path} file={f} readFile={readFile} host={host} />)}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {panel ? panel.buttons.map((b) => (
            <Btn key={b.id} label={panel.pressing === b.id ? `${b.label}…` : b.label} small disabled={b.disabled || panel.pressing === b.id}
              onPress={() => onRun(b, panel)} style={{ alignSelf: 'flex-start', marginTop: 6 }} />
          )) : null}
          {convert ? <Convert entry={entry} convert={convert} /> : null}
        </View>
        {note ? <Text style={{ color: note.kind === 'error' ? t.danger : t.muted, fontSize: 13, marginTop: 4 }}>{note.text}</Text> : null}
      </View>
    </View>
  )
}

/** Turn it into a task, or — once it is one — the task it became, which opens it. */
function Convert({ entry, convert }) {
  const t = useNativeTheme()
  if (entry.converted) {
    const label = entry.converted.text ? `✓ Became “${entry.converted.text}”` : '✓ Converted'
    const look = { color: toneOf(t, 'success').fg, fontWeight: '600', marginTop: 6 }
    return convert.canOpen(entry)
      ? <Pressable onPress={() => convert.open(entry)} accessibilityRole="button"><Text style={look}>{label}</Text></Pressable>
      : <Text style={look}>{label}</Text>
  }
  if (!convert.can(entry)) return null
  return <Btn label={convert.label} small onPress={() => convert.start(entry)} style={{ alignSelf: 'flex-start', marginTop: 6 }} />
}

function EventRow({ entry }) {
  const t = useNativeTheme()
  return (
    <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: t.border }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.muted, marginTop: 6, marginLeft: 13, marginRight: 13 }} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.muted, fontSize: 14 }}>{entry.text}{entry.author ? ` · ${entry.author.name}` : ''}{entry.sub ? ` · ${entry.sub}` : ''}</Text>
        {entry.at ? <Text style={{ color: t.muted, fontSize: 12 }}>{entry.at}</Text> : null}
      </View>
    </View>
  )
}

/** A picture (tap: full screen) or a file (tap: the app's openFile, when it has one); a badge marks it, quiet dims it. */
function Attachment({ file, readFile, host }) {
  const t = useNativeTheme()
  const uri = useStoredPicture(file.path, readFile)
  const [big, setBig] = useState(false)
  const name = file.name || fileLabel(file.path)
  const badge = file.badge ? <Text style={{ color: toneOf(t, 'success').fg, fontWeight: '700', fontSize: 12 }}> {file.badge}</Text> : null
  const dim = file.quiet ? { opacity: 0.5 } : null
  if (uri) {
    return (
      <View style={[{ marginTop: 6 }, dim]}>
        <Pressable onPress={() => setBig(true)} accessibilityRole="imagebutton" accessibilityLabel={`Open ${name}`}>
          <Image source={{ uri }} style={{ width: 120, height: 120, borderRadius: 8 }} />
        </Pressable>
        {badge}
        <Modal visible={big} transparent={false} animationType="fade" onRequestClose={() => setBig(false)}>
          <View style={{ flex: 1, backgroundColor: '#000', justifyContent: 'center' }}>
            <Image source={{ uri }} style={{ flex: 1 }} resizeMode="contain" accessibilityLabel={name} />
            <Btn label="Close" onPress={() => setBig(false)} style={{ position: 'absolute', top: 48, right: 16 }} />
          </View>
        </Modal>
      </View>
    )
  }
  const opens = host && host.openFile && readFile
  const label = <Text style={[{ color: opens ? t.accent : t.ink, marginTop: 6 }, dim]}>📎 {name}{badge}</Text>
  return opens
    ? <Pressable accessibilityRole="button" accessibilityLabel={`Open ${name}`} onPress={() => host.openFile({ path: file.path, name, readFile })}>{label}</Pressable>
    : label
}

function Compose({ compose, host }) {
  const t = useNativeTheme()
  const [uploading, setUploading] = useState(false)
  const [fileError, setFileError] = useState(null)
  const busy = compose.posting || uploading
  const attach = async (camera) => {
    if (!host || !host.pickFile || !compose.upload) return
    setFileError(null)
    try {
      const picked = await host.pickFile({ camera, multiple: Boolean(compose.several) && !camera, accept: compose.fileRules && compose.fileRules.accept })
      if (!picked || !picked.length) return
      const room = compose.several ? (compose.maxFiles ? Math.max(compose.maxFiles - compose.files.length, 0) : picked.length) : 1
      setUploading(true)
      for (const one of picked.slice(0, room)) await compose.upload(one)
    } catch (err) {
      setFileError(err.message || 'Could not attach')
    } finally {
      setUploading(false)
    }
  }
  return (
    <View style={{ marginBottom: GAP }}>
      <TextInput value={compose.text} onChangeText={compose.setText} multiline editable={!compose.posting}
                 placeholder={compose.placeholder} placeholderTextColor={t.muted} accessibilityLabel={compose.placeholder}
                 style={[styles.input, { color: t.ink, borderColor: t.border, backgroundColor: t.field, minHeight: 72, textAlignVertical: 'top' }]} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
        {compose.upload && host && host.pickFile ? (
          <>
            {compose.files.map((f) => (
              <View key={f.path} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS, backgroundColor: t.raised }}>
                <Text style={{ color: t.ink }} numberOfLines={1}>📎 {f.name || fileLabel(f.path)}</Text>
                <Pressable onPress={() => compose.removeFile(f.path)} disabled={busy} accessibilityLabel={`Remove ${f.name || fileLabel(f.path)}`} hitSlop={8}><Text style={{ color: t.muted, fontSize: 18 }}>×</Text></Pressable>
              </View>
            ))}
            {!compose.full ? (
              <>
                <Btn label="Camera" small onPress={() => attach(true)} disabled={busy} />
                <Btn label={uploading ? 'Attaching' : 'Attach'} small busy={uploading} onPress={() => attach(false)} disabled={busy} />
              </>
            ) : null}
          </>
        ) : null}
        <View style={{ flex: 1 }} />
        <Btn label={compose.posting ? 'Posting' : compose.button} variant="primary" small busy={compose.posting} onPress={() => compose.post()} disabled={busy} />
      </View>
      {compose.error || fileError ? <Text style={{ color: t.danger, marginTop: 6 }} accessibilityRole="alert">{compose.error || fileError}</Text> : null}
    </View>
  )
}
