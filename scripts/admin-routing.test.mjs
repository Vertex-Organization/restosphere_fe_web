import assert from 'node:assert/strict'
import test from 'node:test'
import { runnerImport } from 'vite'

const { module: router } = await runnerImport('./src/routes/adminRouter.ts', {
  configFile: false,
  envDir: false,
})

test('admin task and search URLs resolve to their own pages', () => {
  for (const page of ['users/new', 'users/detail', 'users/status', 'roles/assign', 'search']) {
    assert.equal(router.matchAdminRoute(`/staff/admin/${page}/`), page)
    assert.equal(router.adminPath(page), `/staff/admin/${page}`)
  }
  assert.equal(router.matchAdminRoute('/staff/admin/users/detail/missing'), 'not-found')
  assert.equal(router.matchAdminRoute('/staff/manager/users'), 'not-found')
  assert.equal(router.matchAdminRoute('/staff/admin'), 'dashboard')
})

test('account task links preserve ids that contain query string delimiters', () => {
  const accountId = 'NV 1? # & / +'
  for (const page of ['users/detail', 'users/status', 'roles/assign']) {
    const url = new URL(router.adminPath(page, accountId), 'https://restosphere.test')
    assert.equal(router.matchAdminRoute(url.pathname), page)
    assert.deepEqual([...url.searchParams], [['user', accountId]])
  }
})
