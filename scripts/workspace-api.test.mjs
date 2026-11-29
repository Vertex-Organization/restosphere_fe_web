import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'

test('production sources do not import fixture datasets or persist business state locally', () => {
  const uiPreferenceFiles = new Set([
    'hooks/kitchen/useKitchenStation.ts',
    'hooks/kitchen/useNotifyPrefs.ts',
  ])
  for (const file of fs
    .readdirSync('src', { recursive: true })
    .filter((file) => /\.(ts|tsx)$/.test(file))) {
    const source = fs.readFileSync(`src/${file}`, 'utf8')
    assert.doesNotMatch(
      source,
      /from\s+['"][^'"]*(?:mockData|mockAccounts|mockService|devEvents|scripts\/fixtures)/,
      file,
    )
    if (!uiPreferenceFiles.has(file.replaceAll('\\', '/')))
      assert.doesNotMatch(source, /\blocalStorage\b/, file)
  }
  const shifts = fs.readFileSync('src/pages/manager/ShiftsPage.tsx', 'utf8')
  assert.match(
    shifts,
    /const create = [\s\S]*?id: ''/,
    'new shifts leave ID allocation to the server',
  )
})

test('role services call their REST endpoints through the shared authenticated client', () => {
  const expected = {
    'src/api/admin/service.ts': [
      'admin/employees',
      'admin/restaurant',
      'admin/settings',
      'admin/audit-logs',
    ],
    'src/api/kitchen/service.ts': [
      'kitchen/orders',
      'kitchen/items/start',
      'kitchen/items/complete',
      'kitchen/menu-items',
      'kitchen/notifications',
    ],
    'src/api/billing/service.ts': [
      'cashier/bills',
      'cashier/payments',
      'cashier/shifts',
      'cashier/notifications',
      '/items/',
      '/remove',
    ],
    'src/api/tableChanges.ts': ['table-change-requests', '/decision'],
    'src/api/manager/service.ts': [
      'manager/shifts',
      'manager/employees',
      'manager/reservations',
      'manager/notifications',
    ],
  }
  for (const [file, paths] of Object.entries(expected)) {
    const source = fs.readFileSync(file, 'utf8')
    assert.match(source, /authenticatedRequest/, `${file} must use the authenticated client`)
    for (const path of paths) assert.ok(source.includes(path), `${file} must call ${path}`)
  }
})

test('role services no longer call endpoints removed from the backend', () => {
  const removed = {
    'src/api/kitchen/service.ts': ['kitchen/incidents', 'kitchen/menu-requests'],
    'src/api/manager/service.ts': ['manager/incidents', 'manager/approvals'],
    'src/api/billing/service.ts': [
      '/discount',
      'discount-requests',
      'adjustment-requests',
      'void-requests',
      'cashier/requests',
      '/withdraw',
    ],
  }
  for (const file of ['src/api/billing/service.ts', 'src/api/manager/service.ts'])
    assert.match(fs.readFileSync(file, 'utf8'), /from '\.\.\/tableChanges'/, file)
  for (const [file, paths] of Object.entries(removed)) {
    const source = fs.readFileSync(file, 'utf8')
    for (const path of paths) assert.ok(!source.includes(path), `${file} must not call ${path}`)
  }
})
