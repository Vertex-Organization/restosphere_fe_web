import { ROLE_LABEL } from '../../../api/kitchen/labels'
import { hasPermission } from '../../../api/kitchen/rules'
import { localDayKey } from '../../../components/kitchen/format'
import { StaffProfile } from '../../../components/shared/StaffProfile'
import { KitchenLink } from '../../../components/kitchen/KitchenLink'
import { useKitchenSnapshot } from '../../../hooks/kitchen/kitchenDataContext'
import { useNow } from '../../../hooks/kitchen/useNow'
import { kitchenPaths } from '../../../routes/kitchenRouter'

export default function KitchenProfilePage() {
  const { data, user } = useKitchenSnapshot()
  const now = useNow()
  const me = data.staff.find((s) => s.id === user.id) ?? user
  const shiftText = me.shift || 'Không có ca được xếp lúc này'
  const today = localDayKey(now)
  const onToday = (iso?: string) => !!iso && localDayKey(iso) === today
  const started = data.items.filter((i) => i.startedBy === me.id && onToday(i.startedAt)).length
  const finished = data.items.filter((i) => i.readyBy === me.id && onToday(i.readyAt)).length

  const canSetAvailability = hasPermission(me, 'kitchen.menu.availability')

  return (
    <StaffProfile
      name={me.name}
      role={ROLE_LABEL[me.role]}
      facts={[
        ['Ca làm', shiftText],
        ['Tài khoản đăng nhập', me.username],
      ]}
      scope={[
        {
          icon: 'utensils',
          title: 'Tình trạng món',
          detail: canSetAvailability
            ? 'Được báo tạm hết / mở bán lại'
            : 'Chỉ xem, gửi yêu cầu cập nhật',
        },
      ]}
    >
      <section className="k-panel">
        <h2 className="k-panel-title">Hôm nay</h2>
        <p>
          Bạn đã bắt đầu <b>{started}</b> món và hoàn thành <b>{finished}</b> món.{' '}
          <KitchenLink className="k-link" to={kitchenPaths.history}>
            Xem lịch sử chế biến
          </KitchenLink>
        </p>
      </section>
    </StaffProfile>
  )
}
