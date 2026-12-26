// The email document: its changes, what it refuses, and the HTML it sends.
import {
  EMAIL_KIND, EMAIL_BLOCKS, createEmail, addBlock, setBlockProps, moveBlock, removeBlock, copyBlock, findBlock, emailBlocks,
  setEmailProperty, validateEmail, validateDocument, emailHtml, emailWarnings, withBlocks, emailBlockGroups, emailHref, formatText, plainText,
  setColumnCount, emailErrorsByBlock, EMAIL_SETTINGS, emailValues, fillEmail, emailTracked
} from '../src/model.js'

const results = []
const check = (name, cond) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name) }
const throws = (fn, re) => { try { fn(); return false } catch (e) { return re ? re.test(e.message) : true } }
const paths = (doc, blocks) => validateEmail(doc, blocks).errors.map((e) => e.path)

// Every block, two columns with a text and a button: the email a designer makes.
function sample() {
  let d = createEmail({ id: 'win_back_1', name: 'Win-back, first mail', subject: 'We miss you, {{firstName}}', preheader: 'A little something for coming back' })
  d = addBlock(d, 'image').doc
  d = setBlockProps(d, 'b1', { src: 'https://example.com/logo.png', alt: 'Shop logo', width: 160 })
  d = addBlock(d, 'heading').doc
  d = setBlockProps(d, 'b2', { text: 'Hello {{firstName}}', align: 'center' })
  d = addBlock(d, 'text').doc
  d = setBlockProps(d, 'b3', { text: 'It has been a while.\n\nHere is **10% off** — see [the new range]({{rangeLink}}).' })
  d = addBlock(d, 'columns').doc
  d = addBlock(d, 'text', { into: { id: 'b4', column: 0 } }).doc
  d = setBlockProps(d, 'b5', { text: 'Left side' })
  d = addBlock(d, 'button', { into: { id: 'b4', column: 1 } }).doc
  d = setBlockProps(d, 'b6', { label: 'Shop now', href: 'https://example.com/shop?a=1&b=2' })
  d = addBlock(d, 'divider').doc
  d = addBlock(d, 'space').doc
  return d
}

console.log('\nthe document and its changes')
{
  const empty = createEmail({ id: 'e', name: 'E', subject: 'S' })
  check('a new email is the email kind, with the default look and no blocks', empty.kind === EMAIL_KIND && empty.blocks.length === 0 && empty.style.width === 600)
  const a = addBlock(empty, 'heading')
  check('a block gets the next id and its defaults', a.id === 'b1' && a.doc.blocks[0].props.text === 'Heading')
  check('changes never touch the document they were given', empty.blocks.length === 0)
  const d = sample()
  check('blocks go into a column', findBlock(d, 'b6').parentId === 'b4' && findBlock(d, 'b6').column === 1)
  check('every block is listed, columns\' included', emailBlocks(d).map((x) => x.block.id).join() === 'b1,b2,b3,b4,b5,b6,b7,b8')
  check('columns cannot go into a column', throws(() => addBlock(d, 'columns', { into: { id: 'b4', column: 0 } }), /Columns cannot hold columns/))
  check('...nor after a block inside one', throws(() => addBlock(d, 'columns', { after: 'b5' }), /Columns cannot hold columns/))
  check('an unknown type is refused', throws(() => addBlock(d, 'video'), /Unknown email block/))
  const after = addBlock(d, 'text', { after: 'b1' })
  check('after a block: right after it', after.doc.blocks[1].id === after.id)
  check('moving up and down, and staying put at an end', moveBlock(d, 'b2', -1).blocks[0].id === 'b2' && moveBlock(d, 'b1', -1) === d)
  check('moving inside a column', findBlock(moveBlock(addBlock(d, 'text', { into: { id: 'b4', column: 0 } }).doc, 'b9', -1), 'b9').index === 0)
  check('removing from a column', !findBlock(removeBlock(d, 'b6'), 'b6') && findBlock(removeBlock(d, 'b6'), 'b4'))
  const copied = copyBlock(d, 'b4')
  const copyIds = emailBlocks(copied.doc).map((x) => x.block.id)
  check('copying columns copies their blocks, every id new', copied.id === 'b9' && new Set(copyIds).size === copyIds.length && copyIds.length === 11)
  check('a copy is its own: changing it leaves the original', findBlock(setBlockProps(copied.doc, 'b10', { text: 'X' }), 'b5').block.props.text === 'Left side')
  check('a prop set to undefined goes', !('width' in setBlockProps(d, 'b1', { width: undefined }).blocks[0].props))
  check('the subject and the look are set the same way', setEmailProperty(d, 'subject', 'X').subject === 'X' && setEmailProperty(d, 'style.width', 640).style.width === 640)
}

console.log('\nwhat it refuses, and where')
{
  const d = sample()
  check('the sample is a valid email', validateEmail(d).ok)
  check('validateDocument checks an email as an email', validateDocument(d).ok && validateDocument({ ...d, subject: '' }).errors[0].path === 'subject')
  check('no subject', paths({ ...d, subject: ' ' }).includes('subject'))
  check('a font no mail client has', paths(setEmailProperty(d, 'style.font', 'Comic Neue')).includes('style.font'))
  check('a width outside 480–800', paths(setEmailProperty(d, 'style.width', 1200)).includes('style.width'))
  check('a picture with no words for when pictures are hidden', paths(setBlockProps(d, 'b1', { alt: '' })).includes('blocks[0].props.alt'))
  check('a picture from a file, not the web', paths(setBlockProps(d, 'b1', { src: '/uploads/logo.png' })).includes('blocks[0].props.src'))
  check('a javascript: link on a button inside a column', paths(setBlockProps(d, 'b6', { href: 'javascript:alert(1)' })).includes('blocks[3].props.columns[1].blocks[0].props.href'))
  check('a button with nowhere to go', paths(setBlockProps(d, 'b6', { href: '' })).includes('blocks[3].props.columns[1].blocks[0].props.href'))
  check('a {{value}} link is allowed (a per-customer link)', validateEmail(setBlockProps(d, 'b6', { href: '{{offerLink}}?ref=mail' })).ok)
  check('four columns', paths(setBlockProps(d, 'b4', { columns: [{ blocks: [] }, { blocks: [] }, { blocks: [] }, { blocks: [] }] })).includes('blocks[3].props.columns'))
  const nested = setBlockProps(d, 'b4', { columns: [{ blocks: [{ id: 'x1', type: 'columns', props: { columns: [{ blocks: [] }, { blocks: [] }] } }] }, { blocks: [] }] })
  check('columns written inside columns by hand', paths(nested).includes('blocks[3].props.columns[0].blocks[0].type'))
  check('the same id twice', paths({ ...d, blocks: [...d.blocks, { ...d.blocks[0] }] }).includes('blocks[6].id'))
  check('a type that is not a block', paths({ ...d, blocks: [{ id: 'z', type: 'video', props: {} }] }).includes('blocks[0].type'))
  check('a colour that is not one', paths(setBlockProps(d, 'b7', { color: 'red; position:absolute' })).includes('blocks[4].props.color'))
}

console.log('\nthe HTML it sends')
{
  const d = sample()
  const out = emailHtml(d)
  const html = out.html
  check('subject and preheader come back, {{values}} left for the sender', out.subject === 'We miss you, {{firstName}}' && out.preheader === 'A little something for coming back')
  check('a mail client has nothing to warn about', emailWarnings(html).length === 0)
  check('tables for layout; no <style>, flex, grid or positioning', /<table role="presentation"/.test(html) && !/<style|display:\s*(flex|grid)|position:/i.test(html))
  check('every picture has words and a width', [...html.matchAll(/<img\b[^>]*>/g)].every((m) => /\balt="[^"]+"/.test(m[0]) && /\bwidth="\d+"/.test(m[0])))
  check('the picture is no wider than asked', /<img [^>]*width="160"/.test(html))
  check('the preheader is in the inbox line, hidden in the mail', /display:none[^>]*>A little something for coming back<\/div>/.test(html))
  check('Outlook gets the fixed width and the columns as a table', /<!--\[if mso\]><table role="presentation" width="600"/.test(html) && /<!--\[if mso\]><\/td><td width="\d+" valign="top"><!\[endif\]-->/.test(html))
  check('{{values}} stay in text and links', /Hello \{\{firstName\}\}/.test(html) && /href="\{\{rangeLink\}\}"/.test(html))
  check('**bold** and [words](link)', /<strong>10% off<\/strong>/.test(html) && /<a href="\{\{rangeLink\}\}"[^>]*>the new range<\/a>/.test(html))
  check('a blank line is a new paragraph', (html.match(/<p /g) || []).length === 3)
  check('& in a link is escaped once', /href="https:\/\/example\.com\/shop\?a=1&amp;b=2"/.test(html))
  check('the button colour is on the cell too (Outlook)', /<td align="center" bgcolor="#2563eb"/.test(html))
  const hostile = emailHtml(setBlockProps(setBlockProps(d, 'b2', { text: '<script>alert(1)</script>"' }), 'b3', { text: 'see [this](javascript:alert(1)) <img src=x onerror=alert(1)>' })).html
  check('typed markup stays text', !/<script>|<img src=x/.test(hostile) && /&lt;script&gt;alert\(1\)&lt;\/script&gt;&quot;/.test(hostile))
  check('a javascript: link in text becomes the plain words', !/javascript:/.test(hostile) && /see this\)? /.test(hostile))
  check('the plain-text version, in order', out.text === [
    'Shop logo', 'Hello {{firstName}}', 'It has been a while.\n\nHere is 10% off — see the new range ({{rangeLink}}).', 'Left side\n\nShop now: https://example.com/shop?a=1&b=2', '----------'
  ].join('\n\n'))
  let refused = null
  try { emailHtml({ ...d, subject: '' }) } catch (e) { refused = e }
  check('a document it refuses is not drawn at all', refused && refused.code === 'EMAIL_INVALID' && refused.errors[0].path === 'subject')
  check('links: http(s), mailto, tel, {{value}}; nothing else', emailHref('mailto:a@b.c') && emailHref('tel:+1') && emailHref('{{x}}') && !emailHref('javascript:x') && !emailHref('/relative'))
  check('formatText and plainText agree on what is a link', formatText('[a](https://x.y)', '')[0].includes('href="https://x.y"') && plainText('[a](https://x.y)') === 'a (https://x.y)')
}

console.log('\nblocks from the host')
{
  const blocks = withBlocks({
    form: {
      label: 'Form', group: 'Suite',
      defaults: { form: '', button: 'Fill in the form' },
      html: (p) => `<p style="margin:0">Form ${p.form}</p>`,
      text: (p) => `${p.button}: {{formLink}}`,
      check: (p, err) => { if (!p.form) err('form', 'pick a form') }
    }
  })
  let d = addBlock(sample(), 'form', {}, blocks).doc
  check('the palette lists it, in its own group', emailBlockGroups(blocks).some((g) => g.group === 'Suite' && g.types[0].type === 'form'))
  check('ours does not know it', !EMAIL_BLOCKS.form && paths(d).includes('blocks[6].type'))
  check('its own check runs', paths(d, blocks).includes('blocks[6].props.form'))
  d = setBlockProps(d, 'b9', { form: 'interest' })
  const out = emailHtml(d, { blocks })
  check('it draws and writes its text', /Form interest/.test(out.html) && /Fill in the form: \{\{formLink\}\}$/.test(out.text))
}

console.log('\nwhat the designer needs')
{
  const d = sample()
  const three = setColumnCount(d, 'b4', 3)
  check('three columns: a new empty one', findBlock(three, 'b4').block.props.columns.length === 3 && findBlock(three, 'b4').block.props.columns[2].blocks.length === 0)
  const filled = addBlock(three, 'text', { into: { id: 'b4', column: 2 } }).doc
  const back = setColumnCount(filled, 'b4', 2)
  check('back to two: the third column\'s blocks move to the second, nothing lost', findBlock(back, 'b4').block.props.columns[1].blocks.map((b) => b.id).join() === 'b6,b9')
  check('four is refused (left as it was)', setColumnCount(d, 'b4', 4) === d)

  const broken = setBlockProps(setBlockProps({ ...d, subject: '' }, 'b1', { alt: '' }), 'b6', { href: '' })
  const by = emailErrorsByBlock(broken, validateEmail(broken).errors)
  check('problems by block: the email\'s own under _email', by._email[0].field === 'subject')
  check('...a block\'s under its id, with the field', by.b1[0].field === 'props.alt')
  check('...a block inside a column under ITS id, not the columns\'', by.b6 && by.b6[0].field === 'props.href' && !by.b4)

  const draft = emailHtml(broken, { draft: true })
  check('a draft is drawn even with problems', /Hello \{\{firstName\}\}/.test(draft.html))
  check('...every block marked with its id', ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8'].every((id) => draft.html.includes(`data-block="${id}"`)))
  check('...an unfinished block drawn as what it needs', /Image: needs words that say what the picture shows/.test(draft.html) && /Button: needs where the button goes/.test(draft.html))
  check('...an empty column says so', /Empty — add blocks here/.test(emailHtml(addBlock(d, 'columns').doc, { draft: true }).html))
  check('...a look out of range is drawn with the default', /max-width:600px/.test(emailHtml(setEmailProperty(d, 'style.width', 5), { draft: true }).html))
  check('...and the text leaves unfinished blocks out', !/Shop now/.test(draft.text))
  check('the sent HTML carries no designer marks', !/data-block|Empty — add/.test(emailHtml(d).html))
  check('every block has its settings, and the email has its own', Object.values(EMAIL_BLOCKS).every((b) => Array.isArray(b.properties) && b.properties.length) && EMAIL_SETTINGS.some((f) => f.path === 'style.font'))
}

console.log('\nfilling in one recipient\'s values')
{
  let e = createEmail({ id: 'fill', name: 'Fill', subject: 'Hi {{ firstName }}', preheader: 'For {{firstName}}' })
  const put = (type, props, where) => { const r = addBlock(e, type, where || {}); e = setBlockProps(r.doc, r.id, props); return r.id }
  put('heading', { text: 'Hello {{firstName}}' })
  put('text', { text: 'Order **{{orderNo}}** — [track it]({{trackLink}})' })
  put('button', { label: 'Shop', href: '{{shopLink}}?from=mail&x=1' })
  put('image', { src: '{{logo}}', alt: 'Logo of {{shop}}', href: 'https://example.com/a?b=1&c=2' })
  check('the values an email uses, once each, in order', emailValues(e).join() === 'firstName,orderNo,trackLink,shopLink,logo,shop')
  const made = emailHtml(e)
  const v = { firstName: '<b>Ann</b> & "Co"', orderNo: '**7**', trackLink: 'https://t.example/1', shopLink: 'https://shop.example', logo: 'https://cdn.example/l.png', shop: 'Mo\'s' }
  const out = fillEmail(made, v)
  check('subject and preview line filled as plain text', out.subject === 'Hi <b>Ann</b> & "Co"' && out.preheader === 'For <b>Ann</b> & "Co"')
  check('a value in the words is escaped, never markup', out.html.includes('Hello &lt;b&gt;Ann&lt;/b&gt; &amp; &quot;Co&quot;') && !out.html.includes('<b>Ann'))
  check('...and never the text box\'s markup: **7** stays as typed', out.html.includes('<strong>**7**</strong>'))
  check('a value in a link fills the link', out.html.includes('href="https://t.example/1"') && out.html.includes('href="https://shop.example?from=mail&amp;x=1"'))
  check('a value in a picture address and its words', out.html.includes('src="https://cdn.example/l.png"') && out.html.includes('alt="Logo of Mo&#39;s"'))
  check('no {{ }} left anywhere', !/\{\{/.test(out.html + out.subject + out.text))
  check('the text part filled too', out.text.includes('Hello <b>Ann</b>') && out.text.includes('https://t.example/1'))
  check('a missing value is left empty', fillEmail(made, { ...v, firstName: undefined }).subject === 'Hi ')
  check('...but a link left empty is refused: a button that goes nowhere is not sent', throws(() => fillEmail(made, { ...v, shopLink: '' }), /a link/))
  check('a link value that is not a link is refused', throws(() => fillEmail(made, { ...v, shopLink: 'javascript:alert(1)' }), /cannot go in an email/))
  check('...a picture value that is not a web address too', throws(() => fillEmail(made, { ...v, logo: 'data:image/png;base64,x' }), /picture address/))
  check('...and the refusal says what it is', (() => { try { fillEmail(made, { ...v, trackLink: 'file:///etc' }) } catch (x) { return x.code === 'EMAIL_BAD_VALUE' } })())
  const seen = []
  const tracked = fillEmail(made, v, { link: (url, n) => { seen.push([n, url]); return `https://app.example/email/c/abc/${n}` }, pixel: 'https://app.example/email/o/abc' })
  check('tracking: every link handed over in order, filled', seen.map((x) => x[1]).join(' ') === 'https://t.example/1 https://shop.example?from=mail&x=1 https://example.com/a?b=1&c=2' && seen.map((x) => x[0]).join() === '0,1,2')
  check('...and written as what it gave back', (tracked.html.match(/href="https:\/\/app\.example\/email\/c\/abc\/\d"/g) || []).length === 3)
  check('...a 1×1 picture at the end of the body', /<img src="https:\/\/app\.example\/email\/o\/abc" width="1" height="1"[^>]*><\/body>/.test(tracked.html))
  check('the filled email still passes the client checks', emailWarnings(tracked.html).length === 0)
}

console.log('\nwarnings for HTML written by hand')
{
  check('flexbox, positioning, no alt, no width', emailWarnings('<div style="display:flex"><div style="position:absolute"><img src="x"></div></div>').length === 5)
  check('a script', emailWarnings('<table><tr><td><script>x</script></td></tr></table>').some((w) => /Scripts/.test(w.message)))
  check('nothing to say about nothing', emailWarnings('').length === 0)
}

console.log('\nTrack opens and clicks: on for a new email')
{
  const fresh = createEmail({ id: 'e', name: 'E', subject: 'S' })
  check('a new email is tracked', fresh.track === true && emailTracked(fresh))
  check('switched off, it is not', !emailTracked(setEmailProperty(fresh, 'track', false)))
  const before = { ...fresh }
  delete before.track
  check('an email made before the switch is not tracked', !emailTracked(before) && validateEmail(before).ok)
  check('nothing given: not tracked', !emailTracked(null) && !emailTracked(undefined))
  check('only true or false', validateEmail({ ...fresh, track: 'yes' }).errors.some((e) => e.path === 'track' && /true or false/.test(e.message)) && validateEmail(setEmailProperty(fresh, 'track', false)).ok)
  check('the switch changes nothing in the HTML', emailHtml(fresh).html === emailHtml(setEmailProperty(fresh, 'track', false)).html)
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
