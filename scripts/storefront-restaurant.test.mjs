import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'

const load = async (path) => {
  const source = fs.readFileSync(new URL(path, import.meta.url), 'utf8')
  const js = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
  }).outputText
  return import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)
}

const view = await load('../src/api/storefront/restaurantView.ts')
const body = await load('../src/components/sites/sea-crown/contentBody.ts')
const boundary = await load('../src/routes/appBoundaryKey.ts')

const restaurant = (extra = {}) => ({
  name: "The Sea's Crown",
  description: '',
  address: '',
  hotline: '',
  email: '',
  openingHours: '',
  facebook: '',
  instagram: '',
  tiktok: '',
  logoUrl: '',
  coverUrl: '',
  bubbleImageUrls: [],
  ...extra,
})

test('logo falls back to the built-in crab until one is configured', () => {
  assert.equal(view.logoSource(null, '/logo.png'), '/logo.png')
  assert.equal(view.logoSource(restaurant(), '/logo.png'), '/logo.png')
  assert.equal(
    view.logoSource(restaurant({ logoUrl: 'https://cdn.example/crab.png' }), '/logo.png'),
    'https://cdn.example/crab.png',
  )
  assert.equal(view.logoSource(restaurant({ logoUrl: 'javascript:alert(1)' }), '/l.png'), '/l.png')
})

test('bubbles use configured images, then the configured logo, then the default', () => {
  const both = restaurant({
    logoUrl: 'https://cdn.example/logo.png',
    bubbleImageUrls: ['https://cdn.example/a.png', 'not a url', 'https://cdn.example/b.png'],
  })
  assert.deepEqual(view.bubbleSources(both, '/d.png'), [
    'https://cdn.example/a.png',
    'https://cdn.example/b.png',
  ])
  assert.deepEqual(
    view.bubbleSources(restaurant({ logoUrl: 'https://cdn.example/logo.png' }), '/d.png'),
    ['https://cdn.example/logo.png'],
  )
  assert.deepEqual(view.bubbleSources(null, '/d.png'), ['/d.png'])
})

test('only configured https social pages become links', () => {
  const links = view.socialLinks(
    restaurant({ facebook: 'https://facebook.com/seacrown', instagram: 'http://x', tiktok: ' ' }),
  )
  assert.deepEqual(links, [{ kind: 'facebook', url: 'https://facebook.com/seacrown' }])
  assert.deepEqual(view.socialLinks(null), [])
})

test('hotline becomes a tel link only when it has digits', () => {
  assert.equal(view.telHref('0901 234 567'), 'tel:0901234567')
  assert.equal(view.telHref('+84 90-123'), 'tel:+8490123')
  assert.equal(view.telHref(''), '')
})

test('content page slug and paragraphs', () => {
  assert.equal(body.contentSlug('/pages/chinh-sach-doi-tra'), 'chinh-sach-doi-tra')
  assert.equal(body.contentSlug('/pages/Bad_Slug'), null)
  assert.equal(body.contentSlug('/catering'), null)
  assert.deepEqual(body.contentParagraphs('Dòng 1\r\nDòng 2\n\n\nĐoạn 2\n'), [
    ['Dòng 1', 'Dòng 2'],
    ['Đoạn 2'],
  ])
})

test('the guest site keeps one root boundary so a late URL sync cannot remount it', () => {
  // Root URL store missed PageTransition's pushState: it sees /vi, then /vi/catering on a hash popstate.
  assert.equal(
    boundary.appBoundaryKey('/vi', false),
    boundary.appBoundaryKey('/vi/catering', false),
  )
  assert.notEqual(
    boundary.appBoundaryKey('/admin/menu', true),
    boundary.appBoundaryKey('/admin', true),
  )
})

const rules = await load('../src/api/admin/restaurantRules.ts')

test('admin opening hours follow the same rule as the server', () => {
  for (const ok of [
    '',
    '10:00 - 22:00',
    'Thứ 2 - CN: 9h30 – 23h00',
    '18:00 - 02:00',
    '0:00 - 24:00',
  ])
    assert.equal(rules.openingHoursError(ok), '', ok)
  for (const bad of [
    'mở cả ngày',
    '10h - 22h',
    '25:00 - 26:00',
    '10:00 - 22:75',
    '10:00',
    '9:00 - 24:30',
  ])
    assert.equal(rules.openingHoursError(bad), rules.OPENING_HOURS_HINT, bad)
})

test('admin weekly hours follow the same rule as the server', () => {
  const week = rules.defaultWeek()
  assert.equal(week.length, 7)
  assert.equal(rules.weeklyHoursError(week), '')
  const overnight = week.map((d) => ({ ...d, openTime: '18:00', closeTime: '02:00' }))
  assert.equal(rules.weeklyHoursError(overnight), '')
  assert.equal(rules.closesOvernight(overnight[0]), true)
  assert.equal(rules.closesOvernight(week[0]), false)
  const mondayOff = week.map((d) => (d.dayOfWeek === 1 ? { ...d, open: false, openTime: '' } : d))
  assert.equal(rules.weeklyHoursError(mondayOff), '')
  assert.match(rules.weeklyHoursError(week.slice(0, 6)), /7 ngày/)
  assert.match(
    rules.weeklyHoursError(week.map((d) => ({ ...d, closeTime: '11:00' }))),
    /ít nhất 2 giờ/,
  )
  assert.match(rules.weeklyHoursError(week.map((d) => ({ ...d, openTime: '' }))), /HH:mm/)
  assert.match(rules.weeklyHoursError(week.map((d) => ({ ...d, open: false }))), /ít nhất một ngày/)
})
