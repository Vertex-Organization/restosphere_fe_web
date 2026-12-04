import type { ReactNode } from 'react'
import { Icon, type IconName } from '../billing/Icon'
import { StaffAvatar } from '../../layouts/StaffWorkspace'

export interface ProfileScopeItem {
  icon: IconName
  title: string
  detail: string
  granted?: boolean
}

interface StaffProfileProps {
  name: string
  role: string
  position?: string
  facts: [string, string][]
  scope: ProfileScopeItem[]
  children?: ReactNode
}

export function StaffProfile({ name, role, position, facts, scope, children }: StaffProfileProps) {
  return (
    <div className="staff-profile">
      <header className="staff-profile-heading">
        <h1>Cá nhân</h1>
        <p>Thông tin hồ sơ và phạm vi công việc của bạn.</p>
      </header>
      <div className="staff-profile-grid">
        <section className="staff-profile-panel">
          <h2>Thông tin tài khoản</h2>
          <div className="staff-profile-identity">
            <StaffAvatar name={name} />
            <div>
              <h3>{name}</h3>
              <p>{position || role}</p>
            </div>
          </div>
          <dl className="staff-profile-facts">
            {[['Vai trò', role], ...facts].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="staff-profile-panel">
          <h2>Phạm vi công việc</h2>
          <ul className="staff-profile-scope">
            {scope.map(({ icon, title, detail, granted }) => (
              <li key={title} data-granted={granted}>
                <span>
                  <Icon name={icon} size={18} />
                </span>
                <div>
                  <h3>{title}</h3>
                  <p>{detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {children}
    </div>
  )
}
