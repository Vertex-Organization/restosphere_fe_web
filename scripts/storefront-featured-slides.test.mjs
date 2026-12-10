import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'

const file = new URL('../src/components/sites/sea-crown/featuredSlides.ts', import.meta.url)
const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
}).outputText
const { pickSlides, slidesFromBanners } = await import(
  `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
)

const banner = (id, extra = {}) => ({
  id,
  title: `Banner ${id}`,
  description: 'Mô tả',
  imageUrl: `https://cdn.example/${id}.jpg`,
  link: '/menu',
  visible: true,
  ...extra,
})
const fallback = [
  { key: 'crab', title: 'Cua', description: '', image: '/c.webp', alt: 'Cua', photo: false },
]

test('visible banners become slides in API order', () => {
  const slides = slidesFromBanners([banner('a'), banner('b')])
  assert.deepEqual(
    slides.map((s) => [s.title, s.image, s.link, s.photo]),
    [
      ['Banner a', 'https://cdn.example/a.jpg', '/menu', true],
      ['Banner b', 'https://cdn.example/b.jpg', '/menu', true],
    ],
  )
})

test('hidden banners, banners without image and unsafe links are left out', () => {
  const slides = slidesFromBanners([
    banner('hidden', { visible: false }),
    banner('noimg', { imageUrl: ' ' }),
    banner('js', { link: 'javascript:alert(1)' }),
    banner('proto', { link: '//evil.example' }),
  ])
  assert.deepEqual(
    slides.map((s) => [s.key, s.link]),
    [
      ['banner-js', undefined],
      ['banner-proto', undefined],
    ],
  )
})

test('the built-in dishes are shown when there is no banner', () => {
  assert.equal(pickSlides(slidesFromBanners([]), fallback), fallback)
  assert.equal(pickSlides(slidesFromBanners(null), fallback), fallback)
  const api = slidesFromBanners([banner('a')])
  assert.equal(pickSlides(api, fallback), api)
})
