import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'

const dataUrl = (js) => `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
const compile = (path) =>
  ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
  }).outputText
const storeStub = dataUrl(
  'export const createRemoteStore=(s)=>({get:()=>s,use:()=>s,refresh:async()=>{}})',
)
const noModule = dataUrl(
  'export const authenticatedRequest=async()=>{};export const apiRequest=async()=>[]',
)
const load = (path) =>
  import(
    dataUrl(
      compile(path)
        .replace("'./store'", `'${storeStub}'`)
        .replace("'../auth'", `'${noModule}'`)
        .replace("'../client'", `'${noModule}'`),
    )
  )

const { isSafeLink, validateBanner } = await load('../src/api/storefront/banners.ts')
const { slugify, validateContent } = await load('../src/api/storefront/content.ts')
const catalog = await import(
  dataUrl(
    compile('../src/api/storefront/menuCatalog.ts')
      .replace(
        "'../manager/labels'",
        `'${dataUrl('export const matchesSearch=(q,...v)=>!q||v.some(x=>x.toLowerCase().includes(q.toLowerCase()))')}'`,
      )
      .replace(
        "'./menuMeta'",
        `'${dataUrl("export const visibilityOf=(i,m)=>i.status==='DISCONTINUED'?'ARCHIVED':m?.hidden?'DRAFT':'ACTIVE'")}'`,
      ),
  )
)

test('banner links allow site paths and http(s) only', () => {
  for (const ok of ['/menu', '/collections/a?x=1', 'https://a.com', 'http://a.com/x'])
    assert.ok(isSafeLink(ok), ok)
  for (const bad of [
    '',
    'javascript:alert(1)',
    '//evil.com',
    'data:text/html,x',
    'menu',
    'ftp://a.com',
    '/a b',
  ])
    assert.ok(!isSafeLink(bad), bad)
})

test('banner validation reports the first failing field', () => {
  const ok = { title: 'A', description: '', imageUrl: '/x.jpg', link: '/menu', visible: true }
  assert.equal(validateBanner(ok), null)
  assert.equal(validateBanner({ ...ok, title: ' ' }).field, 'title')
  assert.equal(validateBanner({ ...ok, link: 'javascript:1' }).field, 'link')
  assert.equal(validateBanner({ ...ok, imageUrl: '' }).field, 'imageUrl')
})

test('slugify strips Vietnamese diacritics', () => {
  assert.equal(slugify('Chính sách bảo mật & Điều khoản'), 'chinh-sach-bao-mat-dieu-khoan')
})

test('content slugs must be valid and unique', () => {
  const pages = [{ id: '1', slug: 'faq' }]
  const draft = { title: 'T', slug: 'faq', body: '' }
  assert.equal(validateContent(draft, pages).field, 'slug')
  assert.equal(validateContent(draft, pages, '1'), null)
  assert.equal(validateContent({ ...draft, slug: 'Bad Slug' }, []).field, 'slug')
})

test('menu catalog hides archived by default, filters, sorts and paginates', () => {
  const item = (id, name, price, status = 'AVAILABLE', updatedAt = '2026-01-01') => ({
    id,
    name,
    price,
    status,
    updatedAt,
    categoryId: 'c1',
  })
  const items = [
    item('a', 'Cua', 300),
    item('b', 'Bò', 100),
    item('c', 'Gà', 200, 'DISCONTINUED'),
    item('d', 'Mực', 50),
  ]
  const base = { query: '', category: '', visibility: '', sort: 'price-asc' }
  assert.deepEqual(
    catalog.queryMenu(items, { d: { hidden: true } }, base).map((i) => i.id),
    ['d', 'b', 'a'],
  )
  assert.deepEqual(
    catalog.queryMenu(items, {}, { ...base, visibility: 'ARCHIVED' }).map((i) => i.id),
    ['c'],
  )
  assert.deepEqual(
    catalog
      .queryMenu(items, { d: { hidden: true } }, { ...base, visibility: 'DRAFT' })
      .map((i) => i.id),
    ['d'],
  )
  const page = catalog.paginate([1, 2, 3, 4, 5, 6, 7, 8, 9], 99)
  assert.equal(page.page, 2)
  assert.deepEqual(page.rows, [9])
})
