import { useRef, useState, type KeyboardEvent } from 'react'
import {
  buildActiveDishQueue,
  buildReadyDishQueue,
  countLateActive,
  filterActiveDishes,
  prioritizeActiveDishes,
} from '../../../api/kitchen/selectors'
import {
  buildPreorderBoard,
  buildPreorderDishes,
  mergeDishRows,
} from '../../../api/kitchen/preorders'
import type { KitchenOrderItem, KitchenPreorderItem } from '../../../api/kitchen/types'
import { PreorderRejectDialog } from '../../../components/kitchen/PreorderRejectDialog'
import {
  KitchenPreorderDishRow,
  KitchenPreorderReadyRow,
  KitchenUpcomingPreorderRow,
} from '../../../components/kitchen/KitchenPreorderDishRow'
import { filterByStation, STATIONS, type StationId } from '../../../api/kitchen/stations'
import { formatCount, localDayKey } from '../../../components/kitchen/format'
import { KitchenBoardColumn } from '../../../components/kitchen/KitchenBoardColumn'
import { ReportManagerDialog } from '../../../components/kitchen/ReportManagerDialog'
import { StationMenu } from '../../../components/kitchen/StationMenu'
import { RejectItemDialog } from '../../../components/kitchen/KitchenOrderItem'
import { KitchenActionConfirmDialog } from '../../../components/kitchen/KitchenOrderItem'
import { KitchenDishRow, KitchenReadyDishRow } from '../../../components/kitchen/KitchenTicketCard'
import { NewDishPopups } from '../../../components/kitchen/NewDishPopups'
import { useKitchenSnapshot } from '../../../hooks/kitchen/kitchenDataContext'
import { useNewDishPopups } from '../../../hooks/kitchen/useNewDishPopups'
import { useNow } from '../../../hooks/kitchen/useNow'

const refs = (items: KitchenOrderItem[]) => items.map((i) => ({ id: i.id, version: i.version }))

type BoardTab = 'new' | 'preparing' | 'ready' | 'preorder'

const TABS: { id: BoardTab; label: string }[] = [
  { id: 'new', label: 'Mới nhận' },
  { id: 'preparing', label: 'Đang chế biến' },
  { id: 'ready', label: 'Đã xong' },
  { id: 'preorder', label: 'Đặt trước' },
]

export default function KitchenBoardPage() {
  const { data, run, isPending, flashNew, station, setStation } = useKitchenSnapshot()
  const now = useNow()
  const newDishes = useNewDishPopups(data, station)
  const lateOnlyRef = useRef<HTMLButtonElement>(null)
  const [rejectItem, setRejectItem] = useState<KitchenOrderItem | null>(null)
  const [reportItem, setReportItem] = useState<KitchenOrderItem | null>(null)
  const [rejectPreorderItem, setRejectPreorderItem] = useState<KitchenPreorderItem | null>(null)
  const [confirmTable, setConfirmTable] = useState<{
    action: 'start' | 'complete'
    items: KitchenOrderItem[]
    tableCode: string
  } | null>(null)
  const [lateOnly, setLateOnly] = useState(false)
  const [tab, setTab] = useState<BoardTab>(() =>
    filterActiveDishes(
      filterByStation(prioritizeActiveDishes(buildActiveDishQueue(data, now)), data, station),
      'new',
    ).length ||
    filterByStation(buildPreorderDishes(data.preorders, now), data, station).some(
      (dish) => dish.phase === 'new',
    )
      ? 'new'
      : 'preparing',
  )
  const tabRefs = useRef<Record<BoardTab, HTMLButtonElement | null>>({
    new: null,
    preparing: null,
    ready: null,
    preorder: null,
  })
  const preorderBoard = buildPreorderBoard(data.preorders, now)
  const allActive = prioritizeActiveDishes(buildActiveDishQueue(data, now))
  const queue = filterByStation(allActive, data, station)
  const readyToday = filterByStation(buildReadyDishQueue(data, now), data, station).filter(
    (dish) => !!dish.item.readyAt && localDayKey(dish.item.readyAt) === localDayKey(now),
  )
  const allPreorderDishes = buildPreorderDishes(data.preorders, now)
  const preorderDishes = filterByStation(allPreorderDishes, data, station)
  const preorderActive = (phase: 'new' | 'preparing') =>
    preorderDishes.filter((dish) => dish.phase === phase)
  const preorderReadyToday = preorderDishes.filter(
    (dish) =>
      dish.phase === 'ready' &&
      !!dish.item.readyAt &&
      localDayKey(dish.item.readyAt) === localDayKey(now),
  )
  const tabDishes = {
    new: filterActiveDishes(queue, 'new'),
    preparing: filterActiveDishes(queue, 'preparing'),
  }
  const tabPreorderDishes = { new: preorderActive('new'), preparing: preorderActive('preparing') }
  const upcomingCount = preorderBoard.reduce((sum, booking) => sum + booking.items.length, 0)
  const tabCounts: Record<BoardTab, { total: number }> = {
    new: { total: tabDishes.new.length + tabPreorderDishes.new.length },
    preparing: { total: tabDishes.preparing.length + tabPreorderDishes.preparing.length },
    ready: { total: readyToday.length + preorderReadyToday.length },
    preorder: { total: upcomingCount },
  }
  const lateCount =
    countLateActive(queue) +
    countLateActive([...tabPreorderDishes.new, ...tabPreorderDishes.preparing])
  const stationCounts = Object.fromEntries(
    STATIONS.map((option) => [
      option.id,
      filterByStation(allActive, data, option.id).length +
        filterByStation(allPreorderDishes, data, option.id).filter((dish) => dish.phase !== 'ready')
          .length,
    ]),
  ) as Record<StationId, number>
  const activeTab = tab === 'ready' || tab === 'preorder' ? null : tab
  const activeRows = activeTab
    ? mergeDishRows(
        tabDishes[activeTab],
        tabPreorderDishes[activeTab],
        (dish) => dish.item.submittedAt,
        (dish) => !!dish.order.priority,
      ).filter((row) => !lateOnly || row.dish.tone === 'late')
    : []
  const readyRows = mergeDishRows(
    readyToday,
    preorderReadyToday,
    (dish) => dish.item.readyAt ?? '',
  ).filter((row) => !lateOnly || row.dish.tone === 'late')
  const itemsBySession = new Map<string, KitchenOrderItem[]>()
  for (const { item, order } of activeTab ? filterActiveDishes(allActive, activeTab) : []) {
    itemsBySession.set(order.sessionId, [...(itemsBySession.get(order.sessionId) ?? []), item])
  }
  const tableActionType = activeTab === 'new' ? 'start' : 'complete'
  const tableActionLabel = activeTab === 'new' ? 'Bắt đầu cả bàn' : 'Hoàn tất cả bàn'

  const start = (item: KitchenOrderItem) => {
    void run({ type: 'start', items: refs([item]) }, [item.id])
  }
  const complete = (item: KitchenOrderItem) => {
    void run({ type: 'complete', items: refs([item]) }, [item.id])
  }
  const startPreorder = (item: KitchenPreorderItem) => {
    void run({ type: 'start-preorder', items: [{ id: item.id, version: item.version }] }, [item.id])
  }
  const completePreorder = (item: KitchenPreorderItem) => {
    void run({ type: 'complete-preorder', items: [{ id: item.id, version: item.version }] }, [
      item.id,
    ])
  }

  const selectTab = (next: BoardTab, focus = false) => {
    setTab(next)
    if (focus) requestAnimationFrame(() => tabRefs.current[next]?.focus())
  }

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const index = TABS.findIndex((t) => t.id === tab)
    const last = TABS.length - 1
    const target =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? last
          : Math.min(last, Math.max(0, index + (event.key === 'ArrowRight' ? 1 : -1)))
    selectTab(TABS[target].id, true)
  }

  return (
    <div className="k-board" data-tab={tab}>
      <NewDishPopups notice={newDishes.notice} onDismiss={newDishes.dismiss} anchor={lateOnlyRef} />
      {rejectItem && <RejectItemDialog item={rejectItem} onClose={() => setRejectItem(null)} />}
      {reportItem && <ReportManagerDialog item={reportItem} onClose={() => setReportItem(null)} />}
      {rejectPreorderItem && (
        <PreorderRejectDialog
          item={rejectPreorderItem}
          run={run}
          onClose={() => setRejectPreorderItem(null)}
        />
      )}
      {confirmTable && (
        <KitchenActionConfirmDialog
          action={confirmTable.action}
          items={confirmTable.items}
          tableCode={confirmTable.tableCode}
          title={`${confirmTable.action === 'start' ? 'Bắt đầu' : 'Hoàn tất'} ${confirmTable.items.length} món của Bàn ${confirmTable.tableCode}?`}
          onClose={() => setConfirmTable(null)}
          onConfirm={() => {
            const { action, items } = confirmTable
            setConfirmTable(null)
            void run(
              { type: action, items: refs(items) },
              items.map((item) => item.id),
            )
          }}
        />
      )}
      <div className="k-board-bar">
        <StationMenu value={station} counts={stationCounts} onChange={setStation} />
        <div className="k-board-tabs" role="tablist" aria-label="Trạng thái món bếp">
          {TABS.map((t) => {
            const { total } = tabCounts[t.id]
            return (
              <button
                key={t.id}
                ref={(node) => {
                  tabRefs.current[t.id] = node
                }}
                id={`kitchen-tab-${t.id}`}
                type="button"
                role="tab"
                className={`k-board-tab${flashNew && t.id === 'new' ? ' k-board-tab--flash' : ''}`}
                aria-label={`${t.label}, ${total} món`}
                aria-selected={tab === t.id}
                aria-controls={
                  t.id === 'ready'
                    ? 'kitchen-ready'
                    : t.id === 'preorder'
                      ? 'kitchen-preorder'
                      : 'kitchen-active'
                }
                tabIndex={tab === t.id ? 0 : -1}
                onClick={() => selectTab(t.id)}
                onKeyDown={onTabKeyDown}
              >
                <span className="k-board-tab-label">{t.label}</span>
                <span className="k-board-tab-count">{formatCount(total)}</span>
              </button>
            )
          })}
        </div>
        <div className="k-board-bar-tools">
          <button
            ref={lateOnlyRef}
            type="button"
            className="k-chip"
            aria-pressed={lateOnly}
            onClick={() => setLateOnly((value) => !value)}
          >
            Chỉ món quá giờ <span className="k-count">{formatCount(lateCount)}</span>
          </button>
        </div>
      </div>

      <KitchenBoardColumn
        id="kitchen-active"
        labelledBy={`kitchen-tab-${activeTab ?? 'new'}`}
        hidden={tab === 'ready' || tab === 'preorder'}
        tone="active"
        title="Hàng chờ món"
        layout="full"
        hideHeader
        isEmpty={!activeRows.length}
        empty={lateOnly ? 'Không có món quá giờ.' : 'Không có món nào trong mục này.'}
      >
        <div className="k-dish-list" role="list" aria-label="Danh sách món theo thứ tự gọi">
          <div className="k-dish-list-head" aria-hidden="true">
            <span>Món</span>
            <span>Bàn</span>
            <span>Giờ gọi</span>
            <span>Thao tác</span>
          </div>
          {activeTab &&
            activeRows.map((row) => {
              if (row.kind === 'preorder')
                return (
                  <KitchenPreorderDishRow
                    key={`preorder-${row.dish.item.id}`}
                    dish={row.dish}
                    data={data}
                    isPending={isPending}
                    onStart={startPreorder}
                    onComplete={completePreorder}
                    onReject={setRejectPreorderItem}
                  />
                )
              const dish = row.dish
              const tableItems = itemsBySession.get(dish.order.sessionId) ?? []
              const tablePending = tableItems.some((item) => isPending(item.id))
              return (
                <KitchenDishRow
                  key={dish.item.id}
                  dish={dish}
                  data={data}
                  isPending={isPending}
                  onStart={start}
                  onComplete={complete}
                  onReject={setRejectItem}
                  onReport={setReportItem}
                  tableAction={
                    tableItems.length > 1
                      ? {
                          label: tableActionLabel,
                          disabled: tablePending,
                          onSelect: () =>
                            setConfirmTable({
                              action: tableActionType,
                              items: tableItems,
                              tableCode: dish.order.tableCode,
                            }),
                        }
                      : undefined
                  }
                />
              )
            })}
        </div>
      </KitchenBoardColumn>

      <KitchenBoardColumn
        id="kitchen-ready"
        labelledBy="kitchen-tab-ready"
        hidden={tab !== 'ready'}
        tone="ready"
        title="Món đã xong"
        layout="full"
        hideHeader
        isEmpty={!readyRows.length}
        empty={lateOnly ? 'Không có món quá giờ.' : 'Không có món nào đang chờ mang ra.'}
      >
        <div
          className="k-ready-list"
          role="list"
          aria-label="Món đã xong theo thời gian chờ phục vụ"
        >
          <div className="k-ready-list-head" aria-hidden="true">
            <span>Món</span>
            <span>Bàn</span>
            <span>Hoàn thành</span>
            <span>Chờ phục vụ</span>
            <span>Phục vụ bàn</span>
          </div>
          {readyRows.map((row) =>
            row.kind === 'preorder' ? (
              <KitchenPreorderReadyRow
                key={`preorder-${row.dish.item.id}`}
                dish={row.dish}
                data={data}
              />
            ) : (
              <KitchenReadyDishRow key={row.dish.item.id} dish={row.dish} data={data} />
            ),
          )}
        </div>
      </KitchenBoardColumn>

      <KitchenBoardColumn
        id="kitchen-preorder"
        labelledBy="kitchen-tab-preorder"
        hidden={tab !== 'preorder'}
        tone="active"
        title="Món đặt trước"
        layout="full"
        hideHeader
        isEmpty={!preorderBoard.length}
        empty="Không có đơn đặt trước nào chờ đến giờ làm."
      >
        <div className="k-dish-list" role="list" aria-label="Món đặt trước theo giờ bắt đầu làm">
          <div className="k-dish-list-head" aria-hidden="true">
            <span>Món</span>
            <span>Bàn</span>
            <span>Giờ làm</span>
            <span>Thao tác</span>
          </div>
          {preorderBoard.flatMap((booking) =>
            booking.items.map((item) => (
              <KitchenUpcomingPreorderRow
                key={item.id}
                booking={booking}
                item={item}
                data={data}
                isPending={isPending}
                onStart={startPreorder}
                onReject={setRejectPreorderItem}
              />
            )),
          )}
        </div>
      </KitchenBoardColumn>
    </div>
  )
}
