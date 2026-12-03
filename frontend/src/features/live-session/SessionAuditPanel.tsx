import { useQuery } from '@tanstack/react-query'
import type { SessionAuditEventResponse } from '../../api/contracts'
import { getSessionAuditEvents } from '../../api/sessionAuditApi'

const ACTION_LABELS: Readonly<Record<string, string>> = {
  SESSION_STARTED: 'Bắt đầu phiên',
  SESSION_COMPLETED: 'Hoàn tất phiên',
  SESSION_CANCELLED: 'Hủy phiên',
  PARTICIPANT_CHECKED_IN: 'Người chơi điểm danh',
  PARTICIPANT_RESUMED: 'Người chơi tiếp tục',
  PARTICIPANT_PAUSED: 'Tạm nghỉ người chơi',
  PARTICIPANT_STARTED_MATCH: 'Người chơi vào trận',
  PARTICIPANT_LEFT: 'Người chơi rời phiên',
  COURT_ADDED: 'Thêm sân',
  COURT_ENABLED: 'Mở lại sân',
  COURT_DISABLED: 'Tạm khóa sân',
  MATCH_COURT_CHANGED: 'Đổi sân trận',
  MATCH_STARTED: 'Bắt đầu trận',
  MATCH_COMPLETED: 'Hoàn tất trận',
  MATCH_CANCELLED: 'Hủy trận',
  MATCH_PLAYER_REPLACED: 'Đổi người đang chơi',
  MATCH_PLAN_CREATED: 'Tạo kế hoạch trận',
  MATCH_PLAN_PLANNED: 'Lưu kế hoạch trận',
  MATCH_PLAN_ENQUEUED: 'Đưa kế hoạch vào hàng đợi',
  MATCH_PLAN_STARTED: 'Bắt đầu kế hoạch trận',
  MATCH_PLAN_CANCELLED: 'Hủy kế hoạch trận',
  MATCH_PLAN_MOVED: 'Đổi sân kế hoạch trận',
  MATCH_PLAN_REORDERED: 'Đổi thứ tự hàng đợi',
  MATCH_PLAN_UPDATED: 'Chỉnh kế hoạch trận',
  SESSION_FINANCE_UPDATED: 'Cập nhật tài chính',
  FINANCE_SHUTTLE_ADDED: 'Thêm cầu vào chi phí',
  FINANCE_SHUTTLE_REMOVED: 'Xóa cầu khỏi chi phí',
  FINANCE_SHUTTLE_UPDATED: 'Chỉnh chi phí cầu',
}

const ENTITY_LABELS: Readonly<Record<string, string>> = {
  SESSIONS: 'Phiên',
  SESSION_PARTICIPANTS: 'Người chơi',
  SESSION_COURTS: 'Sân',
  MATCHES: 'Trận',
  MATCH_PARTICIPANTS: 'Thành phần trận',
  MATCH_PLANS: 'Kế hoạch trận',
  SESSION_FINANCES: 'Tài chính',
  SESSION_FINANCE_SHUTTLE_ITEMS: 'Cầu',
}

const FIELD_LABELS: Readonly<Record<string, string>> = {
  status: 'Trạng thái',
  session_court_id: 'Sân',
  session_participant_id: 'Người chơi',
  queue_position: 'Vị trí hàng đợi',
  winner_team: 'Đội thắng',
  team_a_score: 'Điểm đội A',
  team_b_score: 'Điểm đội B',
  male_count: 'Số nam',
  male_fee_per_person: 'Phí nam/người',
  female_count: 'Số nữ',
  female_fee_per_person: 'Phí nữ/người',
  court_count: 'Số sân',
  court_hours: 'Giờ sân',
  court_hourly_rate: 'Giá sân/giờ',
  name: 'Tên cầu',
  quantity: 'Số lượng',
  unit_price: 'Đơn giá',
  used_pieces: 'Số trái dùng',
  pieces_per_tube: 'Trái/ống',
}

const ALLOWED_FIELDS = Object.keys(FIELD_LABELS)

interface AuditDiff {
  readonly field: string
  readonly label: string
  readonly before: string
  readonly after: string
}

function valueLabel(value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'boolean') return value ? 'Có' : 'Không'
  if (typeof value === 'number') return new Intl.NumberFormat('vi-VN').format(value)
  if (typeof value === 'string') return value
  return 'Đã thay đổi'
}

export function safeAuditDiff(event: SessionAuditEventResponse): readonly AuditDiff[] {
  const before = event.beforeState ?? {}
  const after = event.afterState ?? {}
  return ALLOWED_FIELDS.flatMap((field) => {
    const left = before[field]
    const right = after[field]
    if (Object.is(left, right)) return []
    return [{
      field,
      label: FIELD_LABELS[field] ?? field,
      before: valueLabel(left),
      after: valueLabel(right),
    }]
  })
}

function timeLabel(value: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(value))
}

function actorLabel(event: SessionAuditEventResponse): string {
  if (event.actorRef) return event.actorRef
  return event.actorType === 'HOST_RUNTIME'
    ? 'Người tổ chức / hệ thống phiên'
    : event.actorType
}

function AuditEventCard({ event }: { readonly event: SessionAuditEventResponse }) {
  const diffs = safeAuditDiff(event)
  return (
    <article className="session-audit-event">
      <div className="session-audit-event-heading">
        <div>
          <strong>{ACTION_LABELS[event.action] ?? event.action}</strong>
          <span>{ENTITY_LABELS[event.entityType] ?? event.entityType}</span>
        </div>
        <time dateTime={event.occurredAt}>{timeLabel(event.occurredAt)}</time>
      </div>
      <p className="session-audit-actor">{actorLabel(event)}</p>
      {diffs.length > 0 ? (
        <dl className="session-audit-diffs">
          {diffs.map((diff) => (
            <div key={diff.field}>
              <dt>{diff.label}</dt>
              <dd><span>{diff.before}</span><b>→</b><span>{diff.after}</span></dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="session-audit-no-diff">Thay đổi vận hành đã được ghi nhận.</p>
      )}
    </article>
  )
}

export function SessionAuditPanel({
  sessionId,
  onClose,
}: {
  readonly sessionId: string
  readonly onClose: () => void
}) {
  const query = useQuery({
    queryKey: ['sessionAuditEvents', sessionId],
    queryFn: ({ signal }) => getSessionAuditEvents(sessionId, signal),
    retry: false,
  })

  return (
    <aside className="session-audit-panel" aria-labelledby="session-audit-heading">
      <header>
        <div>
          <p className="eyebrow">Dấu vết vận hành</p>
          <h2 id="session-audit-heading">Nhật ký phiên</h2>
          <p>100 thay đổi gần nhất, mới nhất ở trên.</p>
        </div>
        <div className="session-audit-actions">
          <button type="button" onClick={() => void query.refetch()} disabled={query.isFetching}>
            {query.isFetching ? 'Đang tải…' : 'Làm mới'}
          </button>
          <button type="button" onClick={onClose}>Đóng</button>
        </div>
      </header>

      {query.isPending && <p>Đang tải nhật ký…</p>}
      {query.isError && (
        <p className="session-audit-error" role="alert">
          Không thể tải nhật ký phiên lúc này.
        </p>
      )}
      {query.data?.length === 0 && <p>Chưa có thay đổi vận hành nào được ghi nhận.</p>}
      {query.data && query.data.length > 0 && (
        <div className="session-audit-list">
          {query.data.map((event) => <AuditEventCard key={event.id} event={event} />)}
        </div>
      )}
      <p className="session-audit-privacy">
        Nhật ký chỉ hiển thị các trường vận hành được cho phép; token truy cập Player và dữ liệu nhạy cảm không được render ở đây.
      </p>
    </aside>
  )
}
