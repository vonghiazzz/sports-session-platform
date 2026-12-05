import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { getPlayerMatchHistory, HistoryRequestError, type HistoryPerson } from '../../api/playerMatchHistoryApi'
import './PlayerMatchHistoryPanel.css'

const formatTime = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short', timeStyle: 'short',
})
const formatRate = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

function People({ people }: { readonly people: readonly HistoryPerson[] }) {
  return <ul>{people.map((person) =>
    <li key={person.participantCode}>#{person.participantCode} {person.displayName}</li>,
  )}</ul>
}

export function PlayerMatchHistoryPanel({ token }: { readonly token: string }) {
  const [page, setPage] = useState(0)
  const [retryReady, setRetryReady] = useState(0)
  const query = useQuery({
    queryKey: ['playerMatchHistory', token, page, 10],
    queryFn: ({ signal }) => getPlayerMatchHistory(token, page, signal),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: 'always',
  })
  const retryAt = query.error instanceof HistoryRequestError ? query.error.retryAt : 0
  useEffect(() => {
    if (!retryAt) return
    const timer = window.setTimeout(() => setRetryReady(retryAt), Math.max(0, retryAt - Date.now()))
    return () => window.clearTimeout(timer)
  }, [retryAt])

  if (query.isPending || query.isFetching) {
    return <p role="status">Đang tải lịch sử chơi…</p>
  }
  if (query.isError || !query.data) {
    const inaccessible = query.error instanceof HistoryRequestError &&
      (query.error.status === 400 || query.error.status === 404)
    return <div role="alert">
      <p>{inaccessible ? 'Không thể truy cập lịch sử của phiên này.' : 'Không thể tải lịch sử chơi.'}</p>
      {!inaccessible && <button type="button" disabled={retryAt > retryReady}
        onClick={() => { if (Date.now() >= retryAt) void query.refetch() }}>Thử lại lịch sử</button>}
      {retryAt > retryReady && <p>Vui lòng chờ trước khi thử lại.</p>}
    </div>
  }

  const { summary, items, totalPages } = query.data
  return <div className="player-history-content">
    <div className="player-history-toolbar">
      <h2>Thống kê phiên hiện tại</h2>
      <button type="button" onClick={() => {
        if (page === 0) void query.refetch()
        else setPage(0)
      }}>Làm mới lịch sử</button>
    </div>
    <dl className="player-history-stats">
      <div><dt>Tổng trận</dt><dd>{summary.totalMatches}</dd></div>
      <div><dt>Thắng</dt><dd>{summary.wins}</dd></div>
      <div><dt>Thua</dt><dd>{summary.losses}</dd></div>
      <div><dt>Tỷ lệ thắng</dt><dd>{summary.winRate === null ? '—' : formatRate.format(summary.winRate) + '%'}</dd></div>
    </dl>
    <p className="player-history-note">Lịch sử theo đội hình được lưu khi kết thúc trận; có thể không phản ánh người đã được thay giữa trận.</p>
    <h2>Các trận đã chơi</h2>
    {items.length === 0 && <p role="status">{summary.totalMatches === 0
      ? 'Bạn chưa có trận hoàn thành trong phiên này.' : 'Trang này không còn trận đấu. Hãy làm mới lịch sử.'}</p>}
    {items.map((item) => <article className="player-history-match" key={item.matchId}>
      <div className="player-history-toolbar">
        <h3>{item.courtName}</h3>
        <strong data-outcome={item.outcome}>{item.outcome === 'WIN' ? 'Thắng' : 'Thua'}</strong>
      </div>
      <p>{formatTime.format(new Date(item.startedAt))} – {formatTime.format(new Date(item.completedAt))}</p>
      <p className="player-history-score">{item.score === null
        ? 'Chưa nhập tỷ số' : item.score.ownTeam + ' – ' + item.score.opponentTeam + ' (đội bạn trước)'}</p>
      <dl>
        <dt>Đồng đội</dt><dd><People people={item.teammates} /></dd>
        <dt>Đối thủ</dt><dd><People people={item.opponents} /></dd>
      </dl>
    </article>)}
    {totalPages > 1 && <nav className="player-history-toolbar" aria-label="Phân trang lịch sử">
      <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Trước</button>
      <span>Trang {page + 1}/{totalPages}</span>
      <button type="button" disabled={page + 1 >= totalPages || (page + 1) * 10 > 10_000}
        onClick={() => setPage(page + 1)}>Sau</button>
    </nav>}
  </div>
}
