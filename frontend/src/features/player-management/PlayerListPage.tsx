import { CollapsibleSection } from '../../components/CollapsibleSection'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { skillLevelLabel, sportLabel } from '../../lib/presentation'
import {
  badmintonProfile,
  formatPlayerRating,
  normalizePlayerSearch,
  PLAYER_SKILL_LEVELS,
  ratedMatchesLabel,
  ratingBasisLabel,
} from './playerManagementModel'
import { usePlayerList } from './usePlayerManagement'
import './PlayerManagement.css'

export function PlayerListPage() {
  const [searchDraft, setSearchDraft] = useState('')
  const [search, setSearch] = useState('')
  const playersQuery = usePlayerList(search)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const total = playersQuery.data?.length ?? 0
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const currentPage = Math.min(page, pageCount)
  const start = (currentPage - 1) * pageSize
  const visiblePlayers = playersQuery.data?.slice(start, start + pageSize) ?? []

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSearch(normalizePlayerSearch(searchDraft))
    setPage(1)
  }

  return (
    <main className="player-management">
      <header className="player-management-header">
        <div>
          <p className="eyebrow">Quản lý người chơi</p>
          <h1>Người chơi</h1>
          <p>
            Xem trình độ do người tổ chức đánh giá và điểm xếp hạng hiện tại
            của từng người chơi.
          </p>
        </div>
        <nav aria-label="Điều hướng quản lý người chơi">
          <Link to="/sessions/new">Tạo phiên mới</Link>
          <Link to="/">Trang chủ</Link>
        </nav>
      </header>

      <CollapsibleSection className="player-panel" labelledBy="player-list-title" label="Danh sách người chơi"
        heading={<div>
          <h2 id="player-list-title">Danh sách người chơi</h2>
          <p className="rating-note">Tìm kiếm sử dụng dữ liệu trực tiếp từ hệ thống.</p>
        </div>}>
        <div className="player-panel-title">
          <form className="player-search" role="search" onSubmit={submitSearch}>
            <label htmlFor="player-search-input">Tên người chơi</label>
            <div>
              <input
                id="player-search-input"
                value={searchDraft}
                placeholder="Nhập tên hoặc mã người chơi"
                onChange={(event) => setSearchDraft(event.target.value)}
              />
              <button disabled={playersQuery.isFetching}>
                {playersQuery.isFetching ? 'Đang tìm…' : 'Tìm kiếm'}
              </button>
            </div>
          </form>
        </div>

        {playersQuery.isPending ? (
          <p className="player-state">Đang tải người chơi...</p>
        ) : playersQuery.isError ? (
          <div className="player-state player-error" role="alert">
            <p>Không thể tải danh sách người chơi.</p>
            <button type="button" onClick={() => void playersQuery.refetch()}>
              Thử lại
            </button>
          </div>
        ) : playersQuery.data.length === 0 ? (
          <p className="player-state">
            {search.length === 0
              ? 'Chưa có người chơi.'
              : 'Không tìm thấy người chơi phù hợp.'}
          </p>
        ) : (
          <>
          <div className="player-list-toolbar">
            <p role="status" aria-live="polite">Hiển thị {start + 1}–{Math.min(start + pageSize, total)} / {total} người chơi</p>
            <label>
              <span>Số người chơi mỗi trang</span>
              <select value={pageSize} onChange={event => {
                setPageSize(Number(event.target.value))
                setPage(1)
              }}>
                {[10, 20, 50].map(size => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
          </div>
          <div className="player-table-wrap" id="player-management-page">
            <table className="player-table">
              <thead>
                <tr>
                  <th>Người chơi</th>
                  <th>Hồ sơ</th>
                  <th>Điểm xếp hạng hiện tại</th>
                  <th aria-label="Thao tác" />
                </tr>
              </thead>
              <tbody>
                {visiblePlayers.map((player) => {
                  const profile = badmintonProfile(player.sportProfiles)
                  return (
                    <tr key={player.id}>
                      <td>
                        <strong>{player.playerCode}</strong>
                        <small>{player.displayName}</small>
                        <small>
                          {player.phoneLast4 == null
                            ? 'Chưa có SĐT'
                            : `SĐT •••• ${player.phoneLast4}`}
                        </small>
                      </td>
                      <td>
                        {profile === undefined ? (
                          'Trình: Chưa xác định'
                        ) : (
                          <>
                            <span>{sportLabel(profile.sport)}</span>
                            <small>Trình: {skillLevelLabel(profile.skillLevel)}</small>
                          </>
                        )}
                      </td>
                      <td>
                        {profile === undefined ? (
                          'Chưa có điểm xếp hạng'
                        ) : !PLAYER_SKILL_LEVELS.some(level => level === profile.skillLevel) || profile.rating == null ? (
                          'Chưa có điểm xếp hạng'
                        ) : (
                          <>
                            <strong>{formatPlayerRating(profile.rating.ratingValue)}</strong>
                            <small>{ratedMatchesLabel(profile.rating.ratedMatches)}</small>
                            <small>{ratingBasisLabel(profile.rating.ratingBasis)}</small>
                          </>
                        )}
                      </td>
                      <td>
                        <Link to={`/players/${encodeURIComponent(player.id)}`}>
                          Xem chi tiết
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {pageCount > 1 && (
            <nav className="player-list-pagination" aria-label="Phân trang người chơi">
              <button type="button" aria-controls="player-management-page" disabled={currentPage === 1}
                onClick={() => setPage(currentPage - 1)}>Trước</button>
              <span aria-live="polite">Trang {currentPage} / {pageCount}</span>
              <button type="button" aria-controls="player-management-page" disabled={currentPage === pageCount}
                onClick={() => setPage(currentPage + 1)}>Sau</button>
            </nav>
          )}
          </>
        )}
      </CollapsibleSection>
    </main>
  )
}
