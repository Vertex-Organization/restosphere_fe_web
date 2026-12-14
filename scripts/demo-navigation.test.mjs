import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'
import { runnerImport } from 'vite'

const require = createRequire(import.meta.url)
const h = React.createElement
const [admin, manager] = await Promise.all(
  ['admin', 'manager'].map(
    async (role) =>
      (await runnerImport(`./src/routes/${role}Router.ts`, { configFile: false, envDir: false }))
        .module,
  ),
)

// Only explicitly supplied dependencies run: providers and services never reach the backend.
function load(file, dependencies = {}) {
  const { outputText } = ts.transpileModule(
    readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8'),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    },
  )
  const module = { exports: {} }
  new Function('require', 'module', 'exports', outputText)(
    (id) => {
      if (Object.hasOwn(dependencies, id)) return dependencies[id]
      if (id === 'react' || id === 'react/jsx-runtime') return require(id)
      throw new Error(`Unstubbed dependency in ${file}: ${id}`)
    },
    module,
    module.exports,
  )
  return module.exports
}

const dates = load('api/manager/dates.ts')
const selectors = load('api/manager/selectors.ts', { './dates': dates })
const labels = load('api/manager/labels.ts')
const now = Date.parse('2026-12-14T12:00:00+07:00')
const at = '2026-12-14T11:20:00+07:00'
const user = { id: 'manager-1', name: 'Quản lý', fullName: 'Quản lý', permissions: ['tables.edit'] }
const managerData = {
  areas: [{ id: 'area-1', name: 'Tầng một' }],
  tables: [
    {
      id: 'table-1',
      code: 'A01',
      areaId: 'area-1',
      status: 'OCCUPIED',
      sessionId: 'session-1',
      seats: 4,
    },
  ],
  sessions: [
    { id: 'session-1', tableId: 'table-1', guests: 3, waiterId: 'waiter-1', startedAt: at },
  ],
  employees: [{ id: 'waiter-1', name: 'Nhân viên An' }],
  orders: [
    {
      id: 'order-1',
      sessionId: 'session-1',
      at,
      round: 2,
      items: [
        { status: 'PREPARING', quantity: 1 },
        { status: 'READY', quantity: 2 },
      ],
    },
  ],
  reservations: [
    {
      id: 'booking-1',
      tableId: 'table-1',
      customer: 'Khách Bình',
      at,
      until: '2026-12-14T13:00:00+07:00',
      status: 'CONFIRMED',
      guests: 3,
    },
  ],
  payments: [{ at, status: 'COMPLETED', amount: 250000 }],
  approvals: [],
  tableChanges: [],
  notifications: [],
}
const adminData = {
  restaurant: { name: 'Nhà hàng kiểm thử' },
  users: [
    {
      id: 'user-1',
      fullName: 'Nguyễn An',
      email: 'an@example.test',
      initials: 'NA',
      role: 'ADMIN',
      status: 'ACTIVE',
      createdAt: at,
    },
  ],
  auditLogs: [
    {
      id: 'log-1',
      action: 'LOGIN',
      target: 'Tài khoản kiểm thử',
      actor: 'Nguyễn An',
      at,
      result: 'SUCCESS',
    },
  ],
}
const noop = () => null
const Link = ({ to, children, ...props }) => h('a', { href: to, ...props }, children)
const Section = ({ title, description, actions, aside, children, className }) =>
  h('section', { className }, title, description, actions, aside, children)
const ui = {
  Icon: noop,
  Filter: noop,
  Empty: noop,
  EmptyState: noop,
  PageHeading: Section,
  PageHeader: Section,
  Panel: Section,
  DetailPage: Section,
  Link,
  AdminLink: Link,
  DataTable: ({ children }) => h('table', null, h('tbody', null, children)),
  Status: ({ value }) => h('span', null, value),
  StatusBadge: ({ status }) => h('span', null, status),
  RoleBadge: ({ role }) => h('span', null, role),
  Facts: ({ items }) =>
    h(
      'dl',
      null,
      items.map(([label, value]) => h('div', { key: label }, label, value)),
    ),
}
const managerDeps = {
  '../../hooks/manager/ManagerDataProvider': { useManagerData: () => ({ data: managerData }) },
  '../../api/manager/auth': { useManagerUser: () => user },
  '../../api/manager/dates': dates,
  '../../api/manager/selectors': selectors,
  '../../api/manager/labels': labels,
  '../../routes/managerRouter': {
    ...manager,
    useManagerUrl: () => ({ params: new URLSearchParams() }),
  },
  '../../components/manager/ui': ui,
  '../../api/client': { ApiError: Error },
}
const render = (Component, props = {}) => renderToStaticMarkup(h(Component, props))
const anchors = (html) => [...html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)].map(([a]) => a).join('')

for (const [role, expected] of [
  ['admin', ['dashboard', 'users', 'roles', 'settings', 'audit-logs', 'profile']],
  [
    'manager',
    [
      'dashboard',
      'reservations',
      'tables',
      'orders',
      'kitchen',
      'approvals',
      'menu',
      'categories',
      'discounts',
      'reports',
    ],
  ],
]) {
  test(`${role} layout renders only demo navigation, including page search`, () => {
    let nav, searchPages
    const router = role === 'admin' ? admin : manager
    const path = router[`${role}Path`]
    const deps = {
      './StaffWorkspace': {
        StaffWorkspace: (props) => {
          nav = props.nav
          return h('main', null, props.children)
        },
      },
      './WorkspacePageSearch': {
        WorkspacePageSearch: ({ pages }) => {
          searchPages = pages
          return null
        },
      },
      [`../hooks/${role}/${role === 'admin' ? 'Admin' : 'Manager'}DataProvider`]: {
        [role === 'admin' ? 'useAdminData' : 'useManagerData']: () => ({
          data: role === 'admin' ? adminData : managerData,
        }),
      },
      [`../api/${role}/auth`]: {
        adminSignOut: noop,
        managerSignOut: noop,
        useManagerUser: () => user,
      },
      [`../routes/${role}Router`]: {
        ...router,
        [role === 'admin' ? 'useAdminUrl' : 'useManagerUrl']: () => ({ url: path('dashboard') }),
      },
      [`../components/${role}/ui`]: ui,
      '../components/shared/SelectMenu': { SelectMenu: noop },
      '../routes/staffRouter': { WORKSPACES: { ADMIN: { base: '/staff/admin' } } },
    }
    const name = role === 'admin' ? 'AdminLayout' : 'ManagerLayout'
    const Layout = load(`layouts/${name}.tsx`, deps)[name]
    assert.match(
      render(Layout, { page: 'dashboard', user, children: 'Workspace content' }),
      /Workspace content/,
    )
    assert.deepEqual(
      nav.map((item) => item.to),
      expected.map((page) => path(page)),
    )
    assert.equal(nav[0].current, true)
    render(Layout, { page: 'search', user })
    assert.deepEqual(
      searchPages.map((item) => item.to),
      [
        ...expected.map((page) => path(page)),
        ...(role === 'manager' ? [path('notifications'), path('profile')] : []),
      ],
    )
  })
}

test('admin dashboard retains restaurant, accounts and audit data without editor quicklinks', () => {
  const Page = load('pages/admin/AdminDashboardPage.tsx', {
    '../../hooks/admin/AdminDataProvider': { useAdminData: () => ({ data: adminData }) },
    '../../components/admin/AccountStats': { AccountStats: noop },
    '../../components/admin/constants': { AUDIT_ACTION_LABELS: { LOGIN: 'Đăng nhập' } },
    '../../components/admin/ui': ui,
    '../../routes/adminRouter': admin,
  }).default
  const html = render(Page)
  for (const text of ['Nhà hàng kiểm thử', 'Nguyễn An', 'an@example.test', 'Tài khoản kiểm thử'])
    assert.ok(html.includes(text), text)
  assert.doesNotMatch(anchors(html), /\/admin\/(restaurant|content)/)
  for (const page of ['users', 'roles', 'settings', 'audit-logs'])
    assert.ok(html.includes(`href="${admin.adminPath(page)}"`), page)
})

test('manager dashboard links order counts and late warnings to order monitoring', () => {
  const Page = load('pages/manager/ManagerDashboardPage.tsx', {
    ...managerDeps,
    '../../hooks/kitchen/useNow': { useNow: () => now },
    '../../api/manager/approvals': { APPROVAL_TYPE_LABEL: {} },
    '../../api/tableChanges': { TABLE_CHANGE_TYPE_LABEL: {}, describeTableChange: noop },
  }).default
  const html = render(Page)
  assert.match(
    html,
    /<a href="\/staff\/manager\/orders" class="m-dash-stat"><span[^>]*>Đơn đang xử lý<\/span><strong[^>]*>1<\/strong><span[^>]*>2 món chờ phục vụ<\/span><\/a>/,
  )
  assert.match(
    html,
    /<a href="\/staff\/manager\/orders\?id=order-1" class="m-todo-row is-danger">[\s\S]*?Bàn A01 chờ món 40 phút[\s\S]*?Lượt 2 · kiểm tra với bếp[\s\S]*?<\/a>/,
  )
  assert.doesNotMatch(anchors(html), /\/manager\/(incidents|banners|customers)/)
  for (const page of ['reports', 'tables', 'reservations', 'orders'])
    assert.ok(html.includes(`href="${manager.managerPath(page)}"`), page)
  assert.ok(html.includes(dates.money(250000)))
  assert.ok(html.includes('Khách Bình'))
})

test('occupied table retains service and booking details with an order link', () => {
  const Page = load('pages/manager/TablesPage.tsx', {
    ...managerDeps,
    '../../routes/managerActions': { managerActionPath: noop },
    '../../components/manager/TableWorkspace': { TableWorkspace: noop },
    '../../components/manager/tableWorkspaceData': { initialTableWorkspace: { areaId: '' } },
    '../../api/manager/rules': { ManagerError: Error },
  }).default
  const html = render(Page, { selectedId: 'table-1' })
  for (const text of ['Bàn A01', 'Đang phục vụ', 'Nhân viên An', 'Khách Bình'])
    assert.ok(html.includes(text), text)
  assert.ok(html.includes(`href="${manager.managerPath('orders')}"`))
  assert.ok(html.includes(`href="${manager.managerPath('reservations', 'booking-1')}"`))
})

for (const kind of ['ORDER', 'TABLE_CHANGE_REQUESTED', 'CASHIER_SHIFT_CLOSED']) {
  for (const read of [false, true]) {
    test(`${kind} notification ${read ? 'read' : 'unread'} retains text and appropriate actions`, async () => {
      const buttons = [],
        commands = [],
        destinations = []
      const path = manager.managerPath(kind === 'ORDER' ? 'orders' : 'approvals', 'detail-1')
      const notification = {
        id: 'notice-1',
        kind,
        title: 'Thông báo kiểm thử',
        body: 'Nội dung vẫn hiển thị',
        at,
        path,
        readBy: read ? [user.id] : [],
      }
      const Page = load('pages/manager/NotificationsPage.tsx', {
        ...managerDeps,
        '../../components/manager/WorkspaceSummary': { WorkspaceSummary: noop },
        '../../hooks/manager/ManagerDataProvider': {
          useManagerData: () => ({
            data: { notifications: [notification] },
            busy: false,
            execute: async (command) => {
              commands.push(command)
            },
          }),
        },
        '../../routes/managerRouter': { navigate: (to) => destinations.push(to) },
        '../../components/manager/ui': {
          ...ui,
          Button: (props) => {
            buttons.push(props)
            return h('button', { disabled: props.disabled }, props.children)
          },
        },
      }).default
      const html = render(Page)
      assert.ok(html.includes(labels.notificationTitle(notification)))
      assert.ok(html.includes(notification.body))
      assert.equal(html.includes('is-unread'), !read)
      const detail = buttons.find((button) => button.children === 'Xem chi tiết')
      const markRead = buttons.find((button) => button.children === 'Đánh dấu đã đọc')
      const markAll = buttons.find((button) => button.children === 'Đánh dấu tất cả đã đọc')
      assert.ok(detail)
      assert.equal(Boolean(markRead), !read)
      assert.equal(markAll.disabled, read)
      if (markRead) {
        markRead.onClick()
        await Promise.resolve()
        assert.deepEqual(commands.splice(0), [{ type: 'notification.read', id: notification.id }])
        assert.deepEqual(destinations, [])
        markAll.onClick()
        await Promise.resolve()
        assert.deepEqual(commands.splice(0), [{ type: 'notification.read', id: undefined }])
      }
      detail.onClick()
      await Promise.resolve()
      assert.deepEqual(commands, read ? [] : [{ type: 'notification.read', id: notification.id }])
      assert.deepEqual(destinations, [path])
    })
  }
}

test('restored and hidden pages still match direct URLs through the real routers', () => {
  for (const page of ['restaurant', 'content', 'content/new', 'content/edit']) {
    assert.equal(admin.matchAdminRoute(admin.adminPath(page)), page)
  }
  for (const page of ['orders', 'kitchen', 'incidents', 'banners', 'customers']) {
    const url = new URL(manager.managerPath(page, 'record-1'), 'https://offline.test')
    assert.equal(manager.matchManagerRoute(url.pathname), page)
    assert.equal(url.searchParams.get('id'), 'record-1')
  }
})
