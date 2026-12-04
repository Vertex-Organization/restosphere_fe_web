import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'

const dataUrl = (js) => `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
const compile = (path) =>
  ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
  }).outputText

const { menuCategoryOptions, validateMenuDraft, validateMenuImage } = await import(
  dataUrl(compile('../src/components/manager/menuDraft.ts'))
)
const managerRouterUrl = dataUrl(
  compile('../src/routes/managerRouter.ts')
    .replace('./staffRouter', dataUrl(compile('../src/routes/staffRouter.ts')))
    .replace(
      './kitchenRouter',
      dataUrl('export const navigate = () => {}; export const useKitchenUrl = () => {}'),
    ),
)
const { managerPath, matchManagerMenuItem, matchManagerRoute } = await import(managerRouterUrl)
const { managerActionPath } = await import(
  dataUrl(compile('../src/routes/managerActions.ts').replace('./managerRouter', managerRouterUrl))
)
const categories = [
  { id: 'starter', name: 'Khai vị', visible: true, sort: 0 },
  { id: 'archive', name: 'Món cũ', visible: false, sort: 1 },
  { id: 'hidden', name: 'Món theo mùa', visible: false, sort: 2 },
]
const draft = {
  name: '  Súp bí đỏ ',
  categoryId: 'starter',
  description: 'Súp dùng nóng',
  price: '40000',
  status: 'AVAILABLE',
  unit: 'portion',
}

test('catalog actions have dedicated routes and encode IDs without breaking other manager routes', () => {
  assert.equal(managerPath('menu-new'), '/staff/manager/menu/new')
  assert.equal(matchManagerRoute(managerPath('menu-new')), 'menu-new')
  for (const page of ['menu-edit', 'menu-delete']) {
    const id = 'món/đặc biệt?'
    const path = managerPath(page, id)
    assert.equal(new URL(path, 'http://localhost').pathname, path)
    assert.deepEqual(matchManagerMenuItem(path), { id, page })
    assert.equal(matchManagerRoute(path), page)
  }
  assert.equal(matchManagerRoute('/staff/manager/menu/%bad/edit'), 'not-found')
  assert.equal(matchManagerRoute('/staff/manager/menu-edit'), 'not-found')
  assert.equal(matchManagerRoute('/staff/manager/menu/starter'), 'not-found')
  assert.equal(matchManagerRoute(managerPath('categories')), 'categories')
  assert.equal(matchManagerRoute(managerPath('search')), 'search')
  assert.equal(managerPath('reservations', 'r1'), '/staff/manager/reservations?id=r1')
})

test('other manager actions reuse the workspace route and preserve encoded values', () => {
  assert.equal(managerActionPath('categories', 'new'), '/staff/manager/menu/categories?action=new')
  assert.equal(
    managerActionPath('shifts', 'edit shift', 'ca / 1&2'),
    '/staff/manager/shifts?id=ca%20%2F%201%262&action=edit%20shift',
  )
})

test('new dishes can only select visible categories and an edited dish can retain its own hidden category', () => {
  const createOptions = menuCategoryOptions(categories)
  const editOptions = menuCategoryOptions(categories, 'archive')
  assert.deepEqual(createOptions, [{ value: 'starter', label: 'Khai vị' }])
  assert.deepEqual(editOptions, [
    { value: 'starter', label: 'Khai vị' },
    { value: 'archive', label: 'Món cũ (đang ẩn)' },
  ])
  assert.equal(
    validateMenuDraft({ ...draft, categoryId: 'archive' }, createOptions).field,
    'categoryId',
  )
  assert.equal(
    validateMenuDraft({ ...draft, categoryId: 'archive' }, editOptions).values.categoryId,
    'archive',
  )
  assert.equal(
    validateMenuDraft({ ...draft, categoryId: 'hidden' }, editOptions).field,
    'categoryId',
  )
})

test('the editor trims names and validates blank, fractional, negative and unsafe prices', () => {
  const options = menuCategoryOptions(categories)
  assert.deepEqual(validateMenuDraft(draft, options).values, {
    ...draft,
    name: 'Súp bí đỏ',
    price: 40000,
  })
  assert.equal(validateMenuDraft({ ...draft, price: '0' }, options).values.price, 0)
  for (const price of ['', ' ', '-1', '4.5', '1000000000000', '9007199254740992'])
    assert.equal(validateMenuDraft({ ...draft, price }, options).field, 'price')
  assert.equal(
    validateMenuDraft({ ...draft, price: '999999999999' }, options).values.price,
    999999999999,
  )
  for (const name of ['', '  ', 'a'.repeat(151)])
    assert.equal(validateMenuDraft({ ...draft, name }, options).field, 'name')
  assert.equal(
    validateMenuDraft({ ...draft, name: 'a'.repeat(150) }, options).values.name.length,
    150,
  )
  assert.equal(
    validateMenuDraft({ ...draft, description: 'a'.repeat(1001) }, options).field,
    'description',
  )
})

test('cover photos support PNG, JPG and WebP only, through the inclusive 5 MiB limit', () => {
  for (const type of ['image/png', 'image/jpeg', 'image/webp']) {
    assert.equal(validateMenuImage({ type, size: 5 * 1024 * 1024 }), '')
    assert.match(validateMenuImage({ type, size: 5 * 1024 * 1024 + 1 }), /5 MB/)
    assert.match(validateMenuImage({ type, size: 0 }), /trống/)
  }
  assert.match(validateMenuImage({ type: 'image/svg+xml', size: 20 }), /PNG, JPG hoặc WebP/)
})
