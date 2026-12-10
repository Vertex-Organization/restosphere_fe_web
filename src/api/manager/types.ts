import type { TableChangeRequest } from '../tableChanges'
import type { ApprovalRequest } from './approvals'

export type Permission =
  | 'tables.edit'
  | 'reservations.edit'
  | 'employees.assign'
  | 'shifts.manage'
  | 'menu.manage'
  | 'reports.export'
export interface ManagerUser {
  id: string
  name: string
  email?: string
  role: 'MANAGER' | 'CASHIER'
  position: string
  permissions: Permission[]
  approvalLimit?: number
}
export interface Area {
  id: string
  name: string
  active: boolean
  sortOrder: number
  floorZone?: number | null
  /** Region on the floor image in percent; null until the floor plan is saved. */
  plan?: { x: number; y: number; w: number; h: number } | null
}
export type TableStatus = 'AVAILABLE' | 'OCCUPIED' | 'CLEANING' | 'OUT_OF_SERVICE'
export interface RestaurantTable {
  id: string
  code: string
  areaId: string
  seats: number
  status: TableStatus
  sessionId?: string
  hasActiveReservation?: boolean
  floorSlot?: number | null
  /** Placement on the floor image in percent (center, size); null = legacy slot. */
  plan?: TablePlacement | null
}
export interface TablePlacement {
  x: number
  y: number
  w: number
  h: number
  rotation: number
  shape: 'RECT' | 'ROUND'
}
/** Body of PUT /manager/floor-plan. */
export interface FloorPlanSave {
  areas: { id: string; name: string; x: number; y: number; w: number; h: number }[]
  tables: (TablePlacement & { id: string; areaId: string; code: string; seats: number })[]
  created: (TablePlacement & { areaId: string; code: string; seats: number })[]
  deleted: string[]
}
export interface TableSession {
  id: string
  tableId: string
  guests: number
  startedAt: string
  waiterId: string
  paymentRequested: boolean
}
export type ReservationStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'ARRIVED'
  | 'SEATED'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'NO_SHOW'
export interface Reservation {
  id: string
  /** Human-readable booking code (RS-ddMMyy-NNN); `id` is the internal UUID. */
  code?: string
  customer: string
  phone?: string
  email?: string
  occasion?: string
  areaId?: string
  source?: 'WEB' | 'PHONE' | 'WALK_IN'
  guests: number
  at: string
  until: string
  tableId: string
  /** Every table held by the booking; a large party may be spread over several. */
  tableIds?: string[]
  status: ReservationStatus
  employeeId: string
  note: string
  preorder?: { menuItemId: string; menuItemName?: string; quantity: number; note?: string }[]
  areaName?: string
  tableCode?: string
  actualGuests?: number
}
export type ItemStatus =
  'SUBMITTED' | 'PREPARING' | 'READY' | 'SERVED' | 'REJECTED' | 'CANCELLED' | 'VOIDED'
export interface OrderItem {
  id: string
  menuId: string
  name: string
  quantity: number
  unitPrice: number
  status: ItemStatus
  note: string
  chefId: string
  readyAt?: string
}
export interface Order {
  id: string
  sessionId: string
  employeeId: string
  at: string
  round: number
  paid: boolean
  items: OrderItem[]
  code?: string
  tableCode?: string
  areaName?: string
}
export interface Employee {
  id: string
  name: string
  department: 'SERVICE' | 'KITCHEN' | 'RECEPTION' | 'CASHIER' | 'MANAGEMENT'
  position: string
  status: 'ACTIVE' | 'LEAVE' | 'INACTIVE'
  areaId: string
  email?: string
  phone?: string | null
  role?: string
  areaName?: string
}
export interface Shift {
  id: string
  name: string
  date: string
  start: string
  end: string
  employeeIds: string[]
  minimum: number
}
export interface MenuCategory {
  id: string
  name: string
  visible: boolean
  sort: number
  group?: 'food' | 'drink'
}
export interface MenuItem {
  id: string
  name: string
  categoryId: string
  price: number
  image: string
  description: string
  status: 'AVAILABLE' | 'SOLD_OUT' | 'DISCONTINUED'
  unit?: 'portion' | 'glass' | 'bottle'
  updatedAt: string
}
export interface ManagerNotification {
  id: string
  title: string
  body: string
  at: string
  path: string
  readBy: string[]
  kind: 'TABLE_CHANGE_REQUESTED' | 'ORDER' | 'CASHIER_SHIFT_CLOSED'
  targetId?: string
}
export interface Bill {
  id: string
  at: string
  shift: 'LUNCH' | 'DINNER'
  guests: number
  discount: number
  items: { name: string; categoryId: string; quantity: number; unitPrice: number }[]
}
export interface Payment {
  id: string
  billId: string
  at: string
  method: 'CASH' | 'TRANSFER'
  amount: number
  status: 'COMPLETED' | 'FAILED' | 'PENDING'
}
/** Messages the manager side sends to other roles (shown only in dev tools until a backend exists). */
export interface OutboxMessage {
  id: string
  kind: 'REQUEST_DECIDED' | 'CANCELLED' | 'TABLE_REASSIGNED'
  audience: 'CASHIER' | 'WAITER' | 'KITCHEN' | 'RECEPTIONIST' | 'MANAGER'
  staffId: string
  title: string
  body: string
  at: string
}
export interface AuditEvent {
  id: string
  at: string
  actorId: string
  entityId: string
  text: string
}
export interface ManagerData {
  schema: 1
  revision: number
  seedDay: string
  areas: Area[]
  tables: RestaurantTable[]
  sessions: TableSession[]
  reservations: Reservation[]
  orders: Order[]
  employees: Employee[]
  shifts: Shift[]
  categories: MenuCategory[]
  menu: MenuItem[]
  tableChanges: TableChangeRequest[]
  approvals: ApprovalRequest[]
  notifications: ManagerNotification[]
  bills: Bill[]
  payments: Payment[]
  history: AuditEvent[]
  outbox: OutboxMessage[]
  me?: ManagerUser
  /** Uploaded floor image; null or missing = the built-in one. */
  floorPlanUrl?: string | null
}
export interface ManagerReport {
  from: string
  to: string
  summary: {
    revenue: number
    payments: number
    bills: number
    averageBill: number
    guests: number
    forfeitedDeposits: number
    forfeitedDepositCount: number
  }
  daily: { day: string; payments: number; revenue: number }[]
  dishes: { name: string; quantity: number; revenue: number }[]
  operations: {
    paidGuests: number
    reservations: number
    arrived: number
    cancelledOrNoShow: number
  }
}
export type ManagerCommand =
  | { type: 'table.move'; id: string; areaId: string; floorSlot: number }
  | { type: 'area.update'; area: Area }
  | { type: 'area.create'; name: string; active: boolean; sortOrder: number }
  | { type: 'area.delete'; id: string }
  | { type: 'table.create'; code: string; seats: number; areaId: string }
  | { type: 'table.delete'; id: string }
  | { type: 'floorPlan.save'; plan: FloorPlanSave }
  | { type: 'floorPlan.image.upload'; contentType: string; data: string }
  | { type: 'floorPlan.image.remove' }
  | { type: 'reservation.move'; id: string; tableId: string; reason: string }
  | {
      type: 'table.update'
      id: string
      code: string
      seats: number
      areaId: string
      inactive: boolean
    }
  | { type: 'employee.assign'; id: string; areaId: string }
  | { type: 'shift.save'; shift: Shift }
  | { type: 'menu.save'; item: MenuItem; creating: boolean }
  | { type: 'menu.delete'; id: string }
  | { type: 'category.save'; category: MenuCategory; creating: boolean }
  | { type: 'category.delete'; id: string }
  | { type: 'approval.decide'; id: string; approve: boolean; reason: string }
  | { type: 'notification.read'; id?: string }
