import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'

const source = fs.readFileSync('src/api/billing/unread.ts', 'utf8')
const js = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
}).outputText
const { countUnread, isNotificationUnread, markNotificationsRead } = await import(
  `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
)

const ME = 'cashier-1'
const make = (id, kind, readBy = []) => ({ id, kind, readBy })
const list = [
  make('a', 'PAYMENT_REQUEST'),
  make('b', 'TABLE_CHANGE_REQUEST'),
  make('c', 'TABLE_CHANGE_DECIDED'),
  make('d', 'TRANSFER_FAILED', [ME]),
  make('e', 'REQUEST_DECIDED', ['other']),
]

test('unread count covers every notification the user has not read, whatever its kind', () => {
  assert.equal(countUnread(list, ME), 4)
  assert.equal(isNotificationUnread(list[3], ME), false)
  assert.equal(isNotificationUnread(list[4], ME), true)
  assert.equal(countUnread([], ME), 0)
})

test('opening one notification lowers the count by one, including table change kinds', () => {
  for (const id of ['a', 'b', 'c']) {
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

test('marking all as read brings the count to zero and leaves other readers untouched', () => {
  const next = markNotificationsRead(list, ME)
  assert.equal(countUnread(next, ME), 0)
  assert.deepEqual(next[4].readBy, ['other', ME])
  assert.equal(countUnread(list, ME), 4)
})
