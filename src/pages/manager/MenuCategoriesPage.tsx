import { useManagerUser } from '../../api/manager/auth'
import { useManagerData } from '../../hooks/manager/ManagerDataProvider'
import { managerPath, navigate, useManagerUrl } from '../../routes/managerRouter'
import { managerActionPath } from '../../routes/managerActions'
import { ManagerError } from '../../api/manager/rules'
import { ApiError } from '../../api/client'
import { DataTable, FormPage, Link, PageHeading, Panel, Status } from '../../components/manager/ui'

const GROUP_OPTIONS = [
  { value: 'food', label: 'Món ăn' },
  { value: 'drink', label: 'Đồ uống' },
]

export default function MenuCategoriesPage() {
  const { data: d, execute } = useManagerData()
  const user = useManagerUser()!
  const { params } = useManagerUrl()
  if (!d) return null
  const canManage = user.permissions.includes('menu.manage')
  const rows = [...d.categories].sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id))
  const listPath = managerPath('categories')
  const action = params.get('action')
  const selected = rows.find((category) => category.id === params.get('id'))
  const close = () => navigate(listPath, { replace: true })

  if (action) {
    if (!canManage || (action !== 'new' && !selected))
      return (
        <PageHeading
          title={canManage ? 'Không tìm thấy danh mục' : 'Bạn không có quyền quản lý danh mục'}
          actions={
            <Link className="k-btn" to={listPath}>
              Về danh sách danh mục
            </Link>
          }
        />
      )

    if (action === 'new' || action === 'edit') {
      const category = action === 'new' ? undefined : selected
      return (
        <FormPage
          key={`${action}:${category?.id ?? ''}`}
          title={category ? 'Chỉnh sửa danh mục' : 'Thêm danh mục'}
          initial={{
            name: category?.name ?? '',
            group: category?.group ?? 'food',
            sort: String(category?.sort ?? rows.length + 1),
            visible: category?.visible ?? true,
          }}
          fields={[
            { key: 'name', label: 'Tên danh mục' },
            { key: 'group', label: 'Nhóm', type: 'select', options: GROUP_OPTIONS },
            { key: 'sort', label: 'Thứ tự hiển thị', type: 'number' },
            { key: 'visible', label: 'Hiển thị danh mục', type: 'checkbox' },
          ]}
          onClose={close}
          onSubmit={async (v) => {
            const name = String(v.name).trim()
            const sort = Number(v.sort)
            if (!name || name.length > 60)
              throw new ManagerError('Nhập tên danh mục, tối đa 60 ký tự.', 'name')
            if (!Number.isInteger(sort) || sort < 1 || sort > 999)
              throw new ManagerError('Thứ tự phải là số nguyên từ 1 đến 999.', 'sort')
            try {
              await execute({
                type: 'category.save',
                creating: !category,
                category: {
                  id: category?.id ?? '',
                  name,
                  sort,
                  visible: !!v.visible,
                  group: v.group === 'drink' ? 'drink' : 'food',
                },
              })
            } catch (error) {
              throw error instanceof ApiError && error.status === 409
                ? new ManagerError('Tên danh mục đã tồn tại.', 'name')
                : error
            }
          }}
        />
      )
    }

    if (action === 'delete' && selected)
      return (
        <FormPage
          key={selected.id}
          title={`Xóa danh mục ${selected.name}`}
          description="Chỉ xóa được danh mục không còn món tham chiếu. Thao tác được ghi vào lịch sử."
          fields={[]}
          initial={{}}
          onClose={close}
          onSubmit={async () => {
            try {
              await execute({ type: 'category.delete', id: selected.id })
            } catch (error) {
              throw error instanceof ApiError && error.status === 409
                ? new Error('Danh mục còn món, hãy chuyển món trước khi xóa.')
                : error
            }
          }}
          submitLabel="Xóa danh mục"
        />
      )
  }

  return (
    <>
      <PageHeading
        title="Danh mục thực đơn"
        description="Sắp xếp danh mục và kiểm soát khả năng hiển thị trên thực đơn."
        actions={
          <>
            <Link className="k-btn" to={managerPath('menu')}>
              Về danh sách món
            </Link>
            {canManage && (
              <Link className="k-btn k-btn--primary" to={managerActionPath('categories', 'new')}>
                Thêm danh mục
              </Link>
            )}
          </>
        }
      />
      <Panel title="Danh sách danh mục">
        <DataTable
          headers={['Thứ tự', 'Tên danh mục', 'Nhóm', 'Số món', 'Hiển thị', '']}
          empty={!rows.length}
          count={rows.length}
        >
          {rows.map((c) => (
            <tr key={c.id}>
              <td>{c.sort}</td>
              <td>
                <strong>{c.name}</strong>
              </td>
              <td>{c.group === 'drink' ? 'Đồ uống' : 'Món ăn'}</td>
              <td>{d.menu.filter((m) => m.categoryId === c.id).length} món</td>
              <td>
                <Status
                  value={c.visible ? 'AVAILABLE' : 'HIDDEN'}
                  label={c.visible ? 'Đang hiển thị' : 'Đã ẩn'}
                />
              </td>
              <td>
                {canManage && (
                  <div className="m-row-actions">
                    <Link
                      className="m-row-action"
                      to={managerActionPath('categories', 'edit', c.id)}
                    >
                      Chỉnh sửa
                    </Link>
                    <Link
                      className="m-row-action m-danger"
                      to={managerActionPath('categories', 'delete', c.id)}
                    >
                      Xóa
                    </Link>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </DataTable>
      </Panel>
    </>
  )
}
