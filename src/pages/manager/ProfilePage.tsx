import { useManagerUser } from '../../api/manager/auth'
import { businessDay } from '../../api/manager/dates'
import { useManagerData } from '../../hooks/manager/ManagerDataProvider'
import { StaffProfile } from '../../components/shared/StaffProfile'

export default function ProfilePage() {
  const user = useManagerUser()!
  const { data: d } = useManagerData()
  if (!d) return null
  const shifts = d.shifts.filter((s) => s.date === businessDay() && s.employeeIds.includes(user.id))
  return (
    <StaffProfile
      name={user.name}
      role="Quản lý nhà hàng"
      position={user.position === user.role ? undefined : user.position}
      facts={[
        [
          'Ca hôm nay',
          shifts.map((s) => `${s.name} · ${s.start}–${s.end}`).join(', ') || 'Chưa phân ca',
        ],
        ['Liên hệ', user.email || 'Chưa có thông tin liên hệ được cấp'],
      ]}
      scope={[
        {
          icon: 'board',
          title: 'Điều hành nhà hàng',
          detail: 'Giám sát bàn, đặt bàn, đơn hàng và tiến độ bếp.',
        },
        {
          icon: 'users',
          title: 'Nhân sự & thực đơn',
          detail: 'Phân công nhân viên, quản lý ca làm và thực đơn.',
        },
        {
          icon: 'checkCircle',
          title: 'Kiểm soát nghiệp vụ',
          detail: 'Duyệt yêu cầu gộp/tách bàn và xem báo cáo nhà hàng.',
        },
      ]}
    />
  )
}
