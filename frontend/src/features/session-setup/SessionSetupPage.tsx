import { CollapsibleSection } from '../../components/CollapsibleSection'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useDraftWorkspace } from './useDraftWorkspace'
import { newDraftId, temporaryId, isTemporaryId, previewVenue, previewCourt, previewPlayer, readJournal, type PublishJournal } from './draftWorkspace'
import type { CreatePlayerRequest } from '../../api/contracts'
import {
  normalizedIdentityName,
  matchesPlayerIdentitySearch,
  playerIdentityLabel,
  playerPhoneLabel,
  possibleDuplicatePlayers,
  duplicateConfirmationKey,
} from '../../lib/playerIdentity'
import { DuplicatePlayerNotice } from '../player-management/DuplicatePlayerNotice'
import type { SkillLevel } from '../../api/contracts'
import { BADMINTON_SKILL_LEVELS } from '../../lib/badmintonSkillLevels'
import {
  formatVietnamDateTime,
  matchFormatLabel,
  skillLevelLabel,
  sportLabel,
} from '../../lib/presentation'
import {
  formatSetupLocalDateTime,
  validateSessionSetupDraft,
} from './sessionSetupModel'
import './SessionSetupPage.css'
import './DraftActions.css'
import { useSessionSetupData } from './useSessionSetupData'
import { useSessionSetupExecution } from './useSessionSetupExecution'
import { BulkRosterImport } from './BulkRosterImport'

const PLAYER_PAGE_SIZES = [10, 20, 50] as const

function toggleSelection(current: readonly string[], id: string): string[] {
  return current.includes(id)
    ? current.filter((currentId) => currentId !== id)
    : [...current, id]
}

export function SessionSetupPage() {
  const { draftId: routeDraftId } = useParams()
  const [draftId] = useState(() => routeDraftId || newDraftId())
  const { draft, update, storageError } = useDraftWorkspace(draftId)
  const { title, date, startTime, endTime, venueId, courtIds: selectedCourtIds, playerIds: selectedPlayerIds } = draft
  const setTitle = (value: string) => update({ title: value })
  const setDate = (value: string) => update({ date: value })
  const setStartTime = (value: string) => update({ startTime: value })
  const setEndTime = (value: string) => update({ endTime: value })
  const setSelectedCourtIds = (fn: (current: readonly string[]) => readonly string[]) => update(current => ({ courtIds: fn(current.courtIds) }))
  const setSelectedPlayerIds = (fn: (current: readonly string[]) => readonly string[]) => update(current => ({ playerIds: fn(current.playerIds) }))
  const [playerSearch, setPlayerSearch] = useState('')
  const [playerPage, setPlayerPage] = useState(1)
  const [playerPageSize, setPlayerPageSize] = useState<number>(20)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkDirty, setBulkDirty] = useState(false)
  const [validationErrors, setValidationErrors] = useState<readonly string[]>([])

  const [showVenueForm, setShowVenueForm] = useState(false)
  const [venueName, setVenueName] = useState('')
  const [venueLocation, setVenueLocation] = useState('')
  const [showCourtForm, setShowCourtForm] = useState(false)
  const [courtName, setCourtName] = useState('')
  const [showPlayerForm, setShowPlayerForm] = useState(false)
  const [playerName, setPlayerName] = useState('')
  const [confirmedDuplicateKey, setConfirmedDuplicateKey] = useState('')
  const [skillLevel, setSkillLevel] = useState<SkillLevel | ''>('')

  const data = useSessionSetupData(isTemporaryId(venueId) ? '' : venueId)
  const allVenues = [...data.venues, ...draft.venues.map(previewVenue)]
  const allCourts = [...data.courts, ...draft.courts.filter(court => court.venueId === venueId).map(previewCourt)]
  const allPlayers = useMemo(() => [...data.players, ...draft.players.map(previewPlayer)], [data.players, draft.players])
  const duplicateCandidates = possibleDuplicatePlayers(allPlayers, playerName)
  const duplicateKey = duplicateConfirmationKey(playerName, duplicateCandidates)
  const duplicateConfirmed = confirmedDuplicateKey === duplicateKey
  const execution = useSessionSetupExecution(draftId)
  let journal: PublishJournal | null = null
  let journalError = false
  try { journal = readJournal(draftId) } catch { journalError = true }
  const draftLocked = journalError || execution.isPending || execution.sessionId !== null || execution.unknownCreateOutcome || journal !== null

  const selectedVenue = allVenues.find((venue) => venue.id === venueId)
  const eligibleCourts = allCourts.filter(
    (court) => court.active && court.sport === 'BADMINTON',
  )
  const badmintonPlayers = useMemo(
    () => allPlayers.filter((player) =>
      player.sportProfiles.some((profile) => profile.sport === 'BADMINTON'),
    ),
    [allPlayers],
  )
  const filteredPlayers = useMemo(
    () =>
      badmintonPlayers.filter(
        (player) => matchesPlayerIdentitySearch(player, playerSearch),
      ),
    [badmintonPlayers, playerSearch],
  )
  const playerPageCount = Math.max(1, Math.ceil(filteredPlayers.length / playerPageSize))
  const currentPlayerPage = Math.min(playerPage, playerPageCount)
  const playerPageStart = (currentPlayerPage - 1) * playerPageSize
  const visiblePlayers = filteredPlayers.slice(playerPageStart, playerPageStart + playerPageSize)
  const selectedCourts = eligibleCourts.filter((court) =>
    selectedCourtIds.includes(court.id),
  )
  const selectedPlayers = badmintonPlayers.filter((player) =>
    selectedPlayerIds.includes(player.id),
  )
  const pendingPlayerCount = selectedPlayerIds.filter(isTemporaryId).length
  const pendingCourtCount = selectedCourtIds.filter(isTemporaryId).length
  const savingBlocked = execution.isPending || bulkBusy
  const formHasUnappliedText = bulkDirty || (showVenueForm && Boolean(venueName.trim() || venueLocation.trim())) ||
    (showCourtForm && Boolean(courtName.trim())) || (showPlayerForm && Boolean(playerName.trim() || skillLevel))
  const [confirmExit, setConfirmExit] = useState(false)
  useEffect(() => {
    if (!storageError && !formHasUnappliedText && !savingBlocked) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [storageError, formHasUnappliedText, savingBlocked])

  function handleCreateVenue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = venueName.trim()
    if (!name || draftLocked || bulkBusy || data.venuesError || data.venuesLoading) return
    const match = allVenues.find(venue => normalizedIdentityName(venue.name) === normalizedIdentityName(name))
    if (match) { setValidationErrors(['Địa điểm cùng tên đã tồn tại. Hãy chọn địa điểm đó.']); return }
    const created = { id: temporaryId(), request: { name, locationText: venueLocation.trim() || null, active: true } }
    if (update(current => ({ venues: [...current.venues, created], venueId: created.id, courtIds: [] }))) {
      setVenueName(''); setVenueLocation(''); setShowVenueForm(false); setValidationErrors([])
    }
  }

  function handleCreateCourt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = courtName.trim()
    if (!name || !venueId || draftLocked || bulkBusy || data.courtsError || data.courtsLoading) return
    if (allCourts.some(court => normalizedIdentityName(court.name) === normalizedIdentityName(name))) {
      setValidationErrors(['Sân cùng tên đã tồn tại. Hãy chọn sân đó.']); return
    }
    const created = { id: temporaryId(), venueId, request: { name, sport: 'BADMINTON' as const, active: true } }
    if (update(current => ({ courts: [...current.courts, created], courtIds: [...current.courtIds, created.id] }))) {
      setCourtName(''); setShowCourtForm(false); setValidationErrors([])
    }
  }

  async function stagePlayer(request: CreatePlayerRequest) {
    if (draftLocked || data.playersError || data.playersLoading) return null
    const created = { id: temporaryId(), request,
      knownMatches: possibleDuplicatePlayers(data.players, request.displayName).map(player => player.id) }
    if (!update(current => ({ players: [...current.players, created], playerIds: [...current.playerIds, created.id] }))) return null
    return previewPlayer(created)
  }

  async function handleCreatePlayer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const displayName = playerName.trim()
    if (!displayName || !skillLevel || draftLocked || bulkBusy || data.playersLoading || data.playersError ||
        (duplicateCandidates.length > 0 && !duplicateConfirmed)) return
    const created = await stagePlayer({ displayName, sport: 'BADMINTON', skillLevel })
    if (created) { setPlayerName(''); setSkillLevel(''); setShowPlayerForm(false) }
  }

  function handleExecute(startImmediately = true) {
    if (bulkBusy || execution.isPending || storageError || journalError || journal?.pending || execution.unknownCreateOutcome) return
    const validation = validateSessionSetupDraft(draft)
    setValidationErrors(validation.errors)
    if (validation.request !== null) {
      execution.execute({
        session: validation.request,
        courtIds: selectedCourtIds,
        playerIds: selectedPlayerIds,
        draftRevision: draft.revision,
        startImmediately: journal?.startImmediately ?? startImmediately,
      })
    }
  }

  return (
    <main className="session-setup">
      <header className="setup-header">
        <div>
          <p className="eyebrow">Thiết lập phiên</p>
          <h1>Tạo phiên mới</h1>
          <p>
            Chuẩn bị địa điểm, sân và người chơi trước khi vào phòng điều hành.
          </p>
        </div>
        <div className="draft-header-actions">
          {savingBlocked ? <button className="draft-action draft-action-header" disabled type="button">Đang xử lý…</button>
            : (storageError || formHasUnappliedText)
              ? <button className="draft-action draft-action-header" type="button" onClick={() => setConfirmExit(true)}>Lưu và thoát</button>
              : <Link className="draft-action draft-action-header" to="/">Lưu và thoát</Link>}
          {confirmExit && (storageError || formHasUnappliedText) && <div className="draft-exit-warning" role="alert">
            <p>Chỉ dữ liệu đã lưu thành công được giữ lại. Nội dung chưa thêm vào nháp hoặc chưa lưu sẽ mất khi thoát.</p>
            <Link className="draft-action draft-action-header" to="/">Vẫn thoát</Link>
            <button type="button" className="draft-action draft-action-header" onClick={() => setConfirmExit(false)}>Tiếp tục chỉnh sửa</button>
          </div>}
        </div>
      </header>

      <div className="setup-draft-notice">
        <div className="draft-save-status" role="status">
          <strong>{storageError ? 'Chưa lưu được bản nháp' : journalError || journal?.pending ? 'Cần kiểm tra kết quả ghi dữ liệu' : savingBlocked ? 'Đang xử lý bản nháp…' : journal ? 'Đang xác nhận phiên' : draft.revision > 0 ? 'Đã lưu nháp trên thiết bị này' : 'Phiên nháp mới'}</strong>
          {draft.updatedAt && <small>Lưu gần nhất: <time dateTime={draft.updatedAt}>{formatVietnamDateTime(draft.updatedAt)}</time></small>}
        </div>
        <p>Nháp này chỉ lưu trên thiết bị hiện tại. Nếu cần nhiều host cùng quản lý, hãy dùng “Đăng phiên dùng chung (chưa bắt đầu)” để lưu thiết lập lên hệ thống; sau đó chia sẻ link quản lý của phiên cho host còn lại.</p>
        {storageError && <p role="alert">{storageError}</p>}
        {journalError && <p role="alert">Không đọc được nhật ký xác nhận. Không gửi lại yêu cầu; kiểm tra dữ liệu trước.</p>}
        {journal?.pending && <p role="alert">Có yêu cầu chưa rõ kết quả: {journal.pending}. Không gửi lại; kiểm tra hệ thống.</p>}
        {journal?.sessionId && !execution.isPending && <Link className="draft-action draft-action-secondary" to={'/sessions/' + journal.sessionId}>Mở phiên đã tạo</Link>}
      </div>
      <CollapsibleSection className="setup-panel" labelledBy="session-info-title" label="Thông tin phiên"
        heading={<div className="setup-section-title">
          <span>1</span>
          <div>
            <h2 id="session-info-title">Thông tin phiên</h2>
            <p className="setup-section-summary">{title.trim() || 'Chưa đặt tên'} · {date && startTime ? formatSetupLocalDateTime(date, startTime) : 'Chưa chọn ngày giờ'}{endTime ? ' – ' + endTime : ''}</p>
          </div>
        </div>}>
        <div className="setup-form-grid">
          <label className="setup-field setup-field-wide">
            <span>Tiêu đề phiên</span>
            <input
              value={title}
              maxLength={160}
              disabled={draftLocked || bulkBusy}
              placeholder="Ví dụ: Cầu lông tối thứ Bảy"
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label className="setup-field">
            <span>Ngày</span>
            <input
              type="date"
              value={date}
              disabled={draftLocked || bulkBusy}
              onChange={(event) => setDate(event.target.value)}
            />
          </label>
          <label className="setup-field">
            <span>Giờ bắt đầu</span>
            <input
              type="time"
              value={startTime}
              disabled={draftLocked || bulkBusy}
              onChange={(event) => setStartTime(event.target.value)}
            />
          </label>
          <label className="setup-field">
            <span>Giờ kết thúc</span>
            <input
              type="time"
              value={endTime}
              disabled={draftLocked || bulkBusy}
              onChange={(event) => setEndTime(event.target.value)}
            />
          </label>
        </div>
        <div className="fixed-values" aria-label="Môn và hình thức thi đấu">
          <span>{sportLabel('BADMINTON')}</span>
          <span>{matchFormatLabel('DOUBLES')}</span>
        </div>
      </CollapsibleSection>

      <CollapsibleSection className="setup-panel" labelledBy="venue-title" label="Địa điểm"
        heading={<div className="setup-section-title">
          <span>2</span>
          <div>
            <h2 id="venue-title">Địa điểm</h2>
            <p className="setup-section-summary">{selectedVenue?.name ?? 'Chưa chọn địa điểm'}{isTemporaryId(venueId) ? ' · Nháp' : ''}</p>
          </div>
        </div>}>
        <label className="setup-field">
          <span>Chọn địa điểm</span>
          <select
            value={venueId}
            disabled={draftLocked || bulkBusy || data.venuesLoading}
            onChange={(event) => {
              update({ venueId: event.target.value, courtIds: [] })
              setShowCourtForm(false)
              data.clearIssue()
            }}
          >
            <option value="">Chọn địa điểm</option>
            {allVenues.map((venue) => (
              <option key={venue.id} value={venue.id} disabled={!venue.active}>
                {venue.name}{isTemporaryId(venue.id) ? ' (Nháp)' : ''}{venue.locationText ? ` — ${venue.locationText}` : ''}
                {!venue.active ? ' (ngừng hoạt động)' : ''}
              </option>
            ))}
          </select>
        </label>
        {data.venuesLoading && <p className="setup-note">Đang tải địa điểm…</p>}
        {data.venuesError && (
          <div className="setup-error-recovery">
            <p className="setup-error" role="alert">
              Không thể tải danh sách địa điểm.
            </p>
            <button
              className="setup-link-button"
              type="button"
              disabled={data.venuesRetrying}
              onClick={() => void data.retryVenues()}
            >
              {data.venuesRetrying ? 'Đang thử lại địa điểm…' : 'Thử lại địa điểm'}
            </button>
          </div>
        )}
        {!draftLocked && (
          <button
            className="draft-action draft-action-secondary draft-add-action"
            type="button"
            disabled={bulkBusy}
            aria-expanded={showVenueForm}
            onClick={() => {
              setShowVenueForm((current) => !current)
              data.clearIssue()
            }}
          >
            + Tạo địa điểm mới
          </button>
        )}
        {showVenueForm && !draftLocked && (
          <form className="inline-create-form" onSubmit={handleCreateVenue}>
            <label className="setup-field">
              <span>Tên địa điểm</span>
              <input
                value={venueName}
                maxLength={120}
                required
                onChange={(event) => {
                  setVenueName(event.target.value)
                  data.clearIssue()
                }}
              />
            </label>
            <label className="setup-field">
              <span>Địa chỉ hoặc mô tả (không bắt buộc)</span>
              <input
                value={venueLocation}
                maxLength={500}
                onChange={(event) => {
                  setVenueLocation(event.target.value)
                  data.clearIssue()
                }}
              />
            </label>
            <button
              className="secondary-setup-button"
              disabled={bulkBusy || data.venuesLoading || data.venuesError || !venueName.trim()}
            >
              Thêm địa điểm vào nháp
            </button>
          </form>
        )}
        {data.issue?.kind === 'venue' && (
          <p className="setup-error" role="alert">{data.issue.message}</p>
        )}
      </CollapsibleSection>

      <CollapsibleSection className="setup-panel" labelledBy="courts-title" label="Sân"
        heading={<div className="setup-section-title">
          <span>3</span>
          <div>
            <h2 id="courts-title">Sân</h2>
            <p className="setup-section-summary">{selectedCourtIds.length} sân đã chọn{pendingCourtCount > 0 ? ' · ' + pendingCourtCount + ' sân mới lưu tạm' : ''}</p>
          </div>
        </div>}>
        {venueId.length === 0 ? (
          <p className="setup-note">Hãy chọn địa điểm trước.</p>
        ) : data.courtsLoading ? (
          <p className="setup-note">Đang tải sân…</p>
        ) : data.courtsError ? (
          <div className="setup-error-recovery">
            <p className="setup-error" role="alert">
              Không thể tải danh sách sân.
            </p>
            <button
              className="setup-link-button"
              type="button"
              disabled={data.courtsRetrying}
              onClick={() => void data.retryCourts()}
            >
              {data.courtsRetrying ? 'Đang thử lại sân…' : 'Thử lại sân'}
            </button>
          </div>
        ) : eligibleCourts.length === 0 ? (
          <p className="setup-note">Địa điểm này chưa có sân cầu lông phù hợp.</p>
        ) : (
          <div className="choice-grid">
            {eligibleCourts.map((court) => (
              <label className="choice-card" key={court.id}>
                <input
                  type="checkbox"
                  checked={selectedCourtIds.includes(court.id)}
                  disabled={draftLocked || bulkBusy}
                  onChange={() =>
                    setSelectedCourtIds((current) =>
                      toggleSelection(current, court.id),
                    )
                  }
                />
                <span>{court.name}{isTemporaryId(court.id) ? ' (Nháp)' : ''}</span>
              </label>
            ))}
          </div>
        )}
        {venueId.length > 0 && selectedVenue?.active && !draftLocked && (
          <button
            className="draft-action draft-action-secondary draft-add-action"
            type="button"
            disabled={bulkBusy}
            aria-expanded={showCourtForm}
            onClick={() => {
              setShowCourtForm((current) => !current)
              data.clearIssue()
            }}
          >
            + Thêm sân
          </button>
        )}
        {showCourtForm && venueId.length > 0 && !draftLocked && (
          <form className="inline-create-form compact-form" onSubmit={handleCreateCourt}>
            <label className="setup-field">
              <span>Tên sân</span>
              <input
                value={courtName}
                maxLength={120}
                required
                onChange={(event) => {
                  setCourtName(event.target.value)
                  data.clearIssue()
                }}
              />
            </label>
            <button
              className="secondary-setup-button"
              disabled={bulkBusy || data.courtsLoading || data.courtsError || !courtName.trim()}
            >
              Thêm sân vào nháp
            </button>
          </form>
        )}
        {data.issue?.kind === 'court' && (
          <p className="setup-error" role="alert">{data.issue.message}</p>
        )}
      </CollapsibleSection>

      <CollapsibleSection className="setup-panel" labelledBy="players-title" label="Người chơi"
        heading={<div className="setup-section-title">
          <span>4</span>
          <div>
            <h2 id="players-title">Người chơi</h2>
            <p className="setup-section-summary">Đã chọn {selectedPlayerIds.length} người chơi.</p>
            {pendingPlayerCount > 0 && <small className="setup-section-summary">{pendingPlayerCount} hồ sơ mới lưu tạm</small>}
          </div>
        </div>}>
        {!draftLocked && (
          <BulkRosterImport
            players={allPlayers}
            disabled={execution.isPending || data.playersLoading || data.playersError || (data.playerCreationPending && !bulkBusy) || (data.issue?.kind === 'player' && data.issue.unknownOutcome)}
            refreshPlayers={async () => {
              const result = await data.retryPlayers()
              return result.isSuccess ? [...result.data, ...draft.players.map(previewPlayer)] : null
            }}
            createPlayer={stagePlayer}
            onSelect={player => update(current => current.playerIds.includes(player.id) ? {} : { playerIds: [...current.playerIds, player.id] })}
            onBusy={setBulkBusy}
            onDirtyChange={setBulkDirty}
          />
        )}
        <label className="setup-field">
          <span>Tìm người chơi</span>
          <input
            type="search"
            value={playerSearch}
            placeholder="Tên, mã hoặc 4 số cuối SĐT"
            disabled={draftLocked || bulkBusy}
            onChange={(event) => {
              setPlayerSearch(event.target.value)
              setPlayerPage(1)
            }}
          />
        </label>
        {data.playersLoading ? (
          <p className="setup-note">Đang tải người chơi…</p>
        ) : data.playersError ? (
          <div className="setup-error-recovery">
            <p className="setup-error" role="alert">
              Không thể tải danh sách người chơi.
            </p>
            <button
              className="setup-link-button"
              type="button"
              disabled={data.playersRetrying}
              onClick={() => void data.retryPlayers()}
            >
              {data.playersRetrying ? 'Đang thử lại người chơi…' : 'Thử lại người chơi'}
            </button>
          </div>
        ) : (
          <>
          <div className="setup-player-page-toolbar">
            <p role="status" aria-live="polite">
              {filteredPlayers.length === 0
                ? '0 người chơi phù hợp'
                : `Hiển thị ${playerPageStart + 1}–${Math.min(playerPageStart + playerPageSize, filteredPlayers.length)} / ${filteredPlayers.length} người chơi`}
            </p>
            <label>
              <span>Số người chơi mỗi trang</span>
              <select
                value={playerPageSize}
                disabled={draftLocked || bulkBusy}
                onChange={(event) => {
                  setPlayerPageSize(Number(event.target.value))
                  setPlayerPage(1)
                }}
              >
                {PLAYER_PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
          </div>
          <div className="player-choice-list" id="setup-player-page">
            {visiblePlayers.map((player) => {
              const profile = player.sportProfiles.find(
                (candidate) => candidate.sport === 'BADMINTON',
              )
              return (
                <label className="choice-card" key={player.id}>
                  <input
                    type="checkbox"
                    checked={selectedPlayerIds.includes(player.id)}
                    disabled={draftLocked || bulkBusy}
                    onChange={() =>
                      setSelectedPlayerIds((current) =>
                        toggleSelection(current, player.id),
                      )
                    }
                  />
                  <span>{playerIdentityLabel(player)}<small className="player-phone-hint">{playerPhoneLabel(player)}</small></span>
                  <small>{profile ? skillLevelLabel(profile.skillLevel) : '—'}</small>
                </label>
              )
            })}
            {visiblePlayers.length === 0 && !data.playersLoading && (
              <p className="setup-note">Không tìm thấy người chơi phù hợp.</p>
            )}
          </div>
          {playerPageCount > 1 && (
            <nav className="setup-player-pagination" aria-label="Phân trang người chơi">
              <button type="button" className="secondary-setup-button"
                aria-controls="setup-player-page"
                disabled={currentPlayerPage === 1}
                onClick={() => setPlayerPage(currentPlayerPage - 1)}>
                Trước
              </button>
              <span aria-live="polite">Trang {currentPlayerPage} / {playerPageCount}</span>
              <button type="button" className="secondary-setup-button"
                aria-controls="setup-player-page"
                disabled={currentPlayerPage === playerPageCount}
                onClick={() => setPlayerPage(currentPlayerPage + 1)}>
                Sau
              </button>
            </nav>
          )}
          </>
        )}
        {!draftLocked && (
          <button
            className="draft-action draft-action-secondary draft-add-action"
            type="button"
            disabled={bulkBusy || execution.isPending}
            aria-expanded={showPlayerForm}
            onClick={() => {
              setShowPlayerForm((current) => !current)
              setPlayerName(playerSearch.trim())
              setConfirmedDuplicateKey('')
              data.clearIssue()
            }}
          >
            + Tạo người chơi mới
          </button>
        )}
        {showPlayerForm && !draftLocked && (
          <form className="inline-create-form" onSubmit={handleCreatePlayer}>
            <label className="setup-field">
              <span>Tên hiển thị</span>
              <input
                value={playerName}
                maxLength={120}
                required
                onChange={(event) => {
                  setPlayerName(event.target.value)
                  setConfirmedDuplicateKey('')
                  data.clearIssue()
                }}
              />
            </label>
            <label className="setup-field">
              <span>Trình độ</span>
              <select
                value={skillLevel}
                onChange={(event) => {
                  setSkillLevel(event.target.value as SkillLevel)
                  data.clearIssue()
                }}
              >
                <option value="">Chọn trình độ</option>
                {BADMINTON_SKILL_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {skillLevelLabel(level)}
                  </option>
                ))}
              </select>
            </label>
            <DuplicatePlayerNotice
              candidates={duplicateCandidates}
              selected={player => selectedPlayerIds.includes(player.id)}
              canSelect={player => player.sportProfiles.some(profile => profile.sport === 'BADMINTON')}
              onSelect={player => {
                if (setSelectedPlayerIds(current => current.includes(player.id) ? current : [...current, player.id])) {
                  setShowPlayerForm(false)
                  setConfirmedDuplicateKey('')
                }
              }}
              confirmed={duplicateConfirmed}
              onConfirm={checked => setConfirmedDuplicateKey(checked ? duplicateKey : '')}
              disabled={bulkBusy || execution.isPending || data.playerCreationPending || data.playersLoading || data.playersError || (data.issue?.kind === 'player' && data.issue.unknownOutcome)}
            />
            <button
              className="secondary-setup-button"
              disabled={
                bulkBusy || execution.isPending || data.playersLoading || data.playersError ||
                (duplicateCandidates.length > 0 && !duplicateConfirmed) ||
                !playerName.trim() || skillLevel === '' ||
                data.playerCreationPending ||
                (data.issue?.kind === 'player' && data.issue.unknownOutcome)
              }
            >
              Thêm người chơi vào nháp
            </button>
          </form>
        )}
        {data.issue?.kind === 'player' && (
          <p className="setup-error" role="alert">{data.issue.message}</p>
        )}
      </CollapsibleSection>

      <CollapsibleSection className="setup-panel setup-review" labelledBy="review-title" label="Xem lại"
        heading={<div className="setup-section-title">
          <span>5</span>
          <div>
            <h2 id="review-title">Xem lại</h2>
            <p className="setup-section-summary">{selectedCourtIds.length} sân · {selectedPlayerIds.length} người chơi</p>
          </div>
        </div>}>
        <dl className="review-details">
          <div><dt>Tiêu đề</dt><dd>{title.trim() || '—'}</dd></div>
          <div>
            <dt>Thời gian Việt Nam</dt>
            <dd>
              {formatSetupLocalDateTime(date, startTime)} –{' '}
              {endTime || '—'}
            </dd>
          </div>
          <div><dt>Địa điểm</dt><dd>{selectedVenue?.name ?? '—'}</dd></div>
          <div>
            <dt>Sân</dt>
            <dd>{selectedCourts.map((court) => court.name).join(', ') || '—'}</dd>
          </div>
          <div>
            <dt>Người chơi ({selectedPlayers.length})</dt>
            <dd>
              {selectedPlayers.map(playerIdentityLabel).join(', ') || '—'}
            </dd>
          </div>
        </dl>

        {!draftLocked && (draft.players.length > 0 || draft.courts.length > 0 || draft.venues.length > 0) && (
          <div className="setup-draft-resources">
            <h3>Hồ sơ mới đang lưu tạm</h3>
            <p className="setup-note">Bỏ chọn hoặc xóa mục không cần; chưa thay đổi database.</p>
            {draft.venues.map(venue => (
              <div key={venue.id}>
                <span>{venue.request.name} · Địa điểm{draft.courts.some(court => court.venueId === venue.id) ? ' (xóa kèm sân nháp tại đây)' : ''}</span>
                <button type="button" className="draft-action draft-action-danger" disabled={bulkBusy}
                  onClick={() => update(current => {
                    const removed = new Set(current.courts.filter(court => court.venueId === venue.id).map(court => court.id))
                    return { venues: current.venues.filter(item => item.id !== venue.id),
                      courts: current.courts.filter(court => court.venueId !== venue.id),
                      venueId: current.venueId === venue.id ? '' : current.venueId,
                      courtIds: current.venueId === venue.id ? [] : current.courtIds.filter(id => !removed.has(id)) }
                  })}>Xóa nháp {venue.request.name}</button>
              </div>
            ))}
            {draft.players.map(player => (
              <div key={player.id}>
                <span>{player.request.displayName} · {skillLevelLabel(player.request.skillLevel)}</span>
                <button type="button" className="draft-action draft-action-danger" disabled={bulkBusy}
                  onClick={() => update(current => ({ players: current.players.filter(item => item.id !== player.id), playerIds: current.playerIds.filter(id => id !== player.id) }))}>Xóa nháp {player.request.displayName}</button>
              </div>
            ))}
            {draft.courts.map(court => (
              <div key={court.id}>
                <span>{court.request.name}</span>
                <button type="button" className="draft-action draft-action-danger" disabled={bulkBusy}
                  onClick={() => update(current => ({ courts: current.courts.filter(item => item.id !== court.id), courtIds: current.courtIds.filter(id => id !== court.id) }))}>Xóa nháp {court.request.name}</button>
              </div>
            ))}
          </div>
        )}
        {validationErrors.length > 0 && (
          <div className="validation-summary" role="alert">
            <strong>Hãy hoàn tất thông tin:</strong>
            <ul>{validationErrors.map((error) => <li key={error}>{error}</li>)}</ul>
          </div>
        )}
        {execution.sessionId !== null && (
          <p className="partial-setup-note">
            Phiên đã được tạo. Các lần tiếp tục sẽ kiểm tra dữ liệu đã lưu và chỉ
            thêm phần còn thiếu.
          </p>
        )}
        {execution.errorMessage && (
          <p className="setup-error" role="alert">{execution.errorMessage}</p>
        )}
        {execution.progressMessage && (
          <p className="setup-progress" role="status">{execution.progressMessage}</p>
        )}
        <div className="draft-publish-actions">
        <button
          className="draft-action draft-action-primary"
          type="button"
          disabled={bulkBusy || Boolean(storageError) || journalError || execution.isPending || execution.unknownCreateOutcome || Boolean(journal?.pending)}
          onClick={() => handleExecute(true)}
        >
          {execution.isPending
            ? execution.progressMessage ?? 'Đang tạo phiên…'
            : journal || execution.sessionId !== null
              ? 'Tiếp tục thiết lập'
              : 'Tạo và bắt đầu phiên'}
        </button>
        {!journal && execution.sessionId === null && !execution.unknownCreateOutcome && (
          <button type="button" className="draft-action draft-action-secondary" disabled={bulkBusy || Boolean(storageError) || journalError || execution.isPending}
            onClick={() => handleExecute(false)}>Đăng phiên dùng chung (chưa bắt đầu)</button>
        )}
        </div>
      </CollapsibleSection>
    </main>
  )
}
