import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'

const load = async (file) => {
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
  }).outputText
  return import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)
}
const { countUnread, isNotificationUnread, markNotificationsRead } = await load(
  'src/api/billing/unread.ts',
)
const { filterByRange } = await load('src/api/kitchen/dayGroups.ts')

const ME = 'kitchen-1'
const NOW = new Date('2026-12-01T12:00:00').getTime()
const day = (offset) => new Date(NOW - offset * 86400000).toISOString()
const make = (id, kind, at, readBy = []) => ({ id, kind, at, readBy })
const list = [
  make('a', 'NEW_ORDER', day(0)),
  make('b', 'PRIORITY', day(1)),
  make('c', 'MENU_REQUEST', day(6)),
  make('d', 'NEW_ORDER', day(0), [ME]),
  make('e', 'INCIDENT', day(9), ['other']),
]

test('kitchen unread count covers every day and every kind', () => {
  assert.equal(countUnread(list, ME), 4)
  assert.equal(filterByRange(list, NOW, 'today').length, 2)
  assert.equal(countUnread(filterByRange(list, NOW, 'today'), ME), 1)
  assert.equal(filterByRange(list, NOW, 'all').length, list.length)
  assert.equal(countUnread(filterByRange(list, NOW, 'all'), ME), 4)
})

test('bell count matches the recent range the bell link opens', () => {
  const recent = filterByRange(list, NOW, '3days')
  assert.deepEqual(
    recent.map((n) => n.id),
    ['a', 'b', 'd'],
  )
  assert.equal(countUnread(recent, ME), 2)
})

test('opening a notification lowers the kitchen count by one', () => {
  for (const id of ['a', 'b', 'c', 'e']) {
    const next = markNotificationsRead(list, ME, [id])
    assert.equal(countUnread(next, ME), 3)
    assert.equal(
      isNotificationUnread(
        next.find((n) => n.id === id),
        ME,
      ),
      false,
    )
  }
  assert.equal(countUnread(markNotificationsRead(list, ME, ['d']), ME), 4)
})

test('marking all read brings the kitchen count to zero', () => {
  const next = markNotificationsRead(list, ME)
  assert.equal(countUnread(next, ME), 0)
  assert.equal(countUnread(list, ME), 4)
})
