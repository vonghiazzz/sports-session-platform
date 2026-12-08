import { CollapsibleSection } from '../../components/CollapsibleSection'
import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { PlayerResponse, SkillLevel } from '../../api/contracts'
import { HttpError } from '../../api/http'
import { phoneSuffixCandidates, playerIdentityLabel } from '../../lib/playerIdentity'
import { BADMINTON_INITIAL_RATING } from '../../lib/badmintonSkillLevels'
import {
  formatVietnamDateTime,
  skillLevelLabel,
  sportLabel,
} from '../../lib/presentation'
import {
  badmintonProfile,
  formatPlayerRating,
  formatPlayerRatingDelta,
  PLAYER_SKILL_LEVELS,
  ratedMatchesLabel,
  ratingBasisLabel,
  ratingOutcomeLabel,
} from './playerManagementModel'
import {
  usePlayerDetail,
  usePlayerIdentityUpdate,
  usePlayerList,
  usePlayerRatingHistory,
  usePlayerSkillLevelUpdate,
} from './usePlayerManagement'
import './PlayerManagement.css'

export function PlayerDetailPage() {
  const { playerId = '' } = useParams()
  const playerQuery = usePlayerDetail(playerId)
  const identityUpdate = usePlayerIdentityUpdate(playerId)
  const skillUpdate = usePlayerSkillLevelUpdate(playerId)
  const [identityEdit, setIdentityEdit] = useState<{
    readonly baseUpdatedAt: PlayerResponse['updatedAt']
    readonly displayName: string
    readonly newPhoneNumber: string
    readonly clearPhoneNumber: boolean
  } | null>(null)
  const authoritativePlayer = playerQuery.data
  const identityDraft =
    authoritativePlayer !== undefined &&
    identityEdit?.baseUpdatedAt === authoritativePlayer.updatedAt
      ? identityEdit
      : {
          baseUpdatedAt: authoritativePlayer?.updatedAt ?? '',
          displayName: authoritativePlayer?.displayName ?? '',
          newPhoneNumber: '',
          clearPhoneNumber: false,
        }

  const checkPhone = !identityDraft.clearPhoneNumber && identityDraft.newPhoneNumber.replace(/\D/g, '').length >= 10
  const referencePlayers = usePlayerList('', checkPhone)
  const phoneCandidates = checkPhone ? phoneSuffixCandidates(referencePlayers.data ?? [], identityDraft.newPhoneNumber, playerId) : []

  function updateIdentityDraft(
    patch: Partial<Pick<
      NonNullable<typeof identityEdit>,
      'displayName' | 'newPhoneNumber' | 'clearPhoneNumber'
    >>,
  ) {
    if (authoritativePlayer === undefined) return
    setIdentityEdit((current) => {
      const base =
        current?.baseUpdatedAt === authoritativePlayer.updatedAt
          ? current
          : {
              baseUpdatedAt: authoritativePlayer.updatedAt,
              displayName: authoritativePlayer.displayName,
              newPhoneNumber: '',
              clearPhoneNumber: false,
            }
      return { ...base, ...patch }
    })
  }
  const profile = playerQuery.data === undefined
    ? undefined
    : badmintonProfile(playerQuery.data.sportProfiles)
  const assessed = profile !== undefined && PLAYER_SKILL_LEVELS.some(level => level === profile.skillLevel)
  const rating = assessed ? profile?.rating : null
  const ratingHistoryQuery = usePlayerRatingHistory(
    playerId,
    'BADMINTON',
    'DOUBLES',
    playerQuery.isSuccess && rating != null,
  )
  const [skillEdit, setSkillEdit] = useState<{
    readonly baseSkill: SkillLevel | null
    readonly selectedSkill: SkillLevel
  } | null>(null)
  const [recalibrateRating, setRecalibrateRating] = useState(false)
  const currentSkill = profile?.skillLevel ?? null
  const selectedSkill = skillEdit !== null && skillEdit.baseSkill === currentSkill
    ? skillEdit.selectedSkill
    : currentSkill ?? ''

  function submitIdentity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (
      identityDraft.displayName.trim().length === 0 ||
      identityUpdate.isPending
    ) {
      return
    }
    identityUpdate.mutate({
      displayName: identityDraft.displayName.trim(),
      newPhoneNumber: identityDraft.newPhoneNumber.trim().length === 0
        ? null
        : identityDraft.newPhoneNumber.trim(),
      clearPhoneNumber: identityDraft.clearPhoneNumber,
    })
  }

  function submitSkill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (
      !playerQuery.isSuccess ||
      selectedSkill === '' ||
      selectedSkill === currentSkill ||
      skillUpdate.isPending ||
      skillUpdate.outcomeUnknown
    ) {
      return
    }
    void skillUpdate.update(
      'BADMINTON',
      selectedSkill,
      rating?.ratingBasis === 'PERSISTED' && recalibrateRating,
    )
  }

  if (playerId.length === 0) {
    return <PlayerDetailFailure message="Mã người chơi không hợp lệ." />
  }

  if (playerQuery.isPending) {
    return (
      <main className="player-management">
        <p className="player-state">Đang tải thông tin người chơi...</p>
      </main>
    )
  }

  if (playerQuery.isError) {
    const notFound = playerQuery.error instanceof HttpError
      && playerQuery.error.status === 404
    return (
      <PlayerDetailFailure
        message={notFound
          ? 'Không tìm thấy người chơi.'
          : 'Không thể tải thông tin người chơi.'}
        retry={notFound ? undefined : () => void playerQuery.refetch()}
      />
    )
  }

  const player = playerQuery.data

  return (
    <main className="player-management">
      <header className="player-management-header">
        <div>
          <p className="eyebrow">Hồ sơ người chơi</p>
          <p className="player-code">{player.playerCode}</p>
          <h1>{player.displayName}</h1>
          <p>
            Trình độ do người tổ chức quản lý. Khi đánh giá ban đầu sai, người
            tổ chức có thể hiệu chỉnh điểm xếp hạng theo trình mới; sau đó hệ
            thống tiếp tục học từ kết quả thi đấu.
          </p>
        </div>
        <Link to="/players">Về danh sách</Link>
      </header>

      <CollapsibleSection className="player-panel" labelledBy="identity-title" label="Thông tin nhận diện"
        heading={<h2 id="identity-title">Thông tin nhận diện</h2>}>

        <dl className="player-details">
          <div>
            <dt>Số điện thoại hiện tại</dt>
            <dd>
              {player.phoneLast4 == null
                ? 'Chưa có số điện thoại'
                : `•••• ${player.phoneLast4}`}
            </dd>
          </div>
        </dl>
        <form className="skill-form" onSubmit={submitIdentity}>
          <label htmlFor="player-display-name">Tên người chơi</label>
          <input
            id="player-display-name"
            value={identityDraft.displayName}
            disabled={identityUpdate.isPending}
            onChange={(event) =>
              updateIdentityDraft({ displayName: event.target.value })
            }
          />
          <label htmlFor="player-phone-update">Số điện thoại mới</label>
          <input
            id="player-phone-update"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="Để trống nếu giữ nguyên"
            value={identityDraft.newPhoneNumber}
            disabled={identityUpdate.isPending || identityDraft.clearPhoneNumber}
            onChange={(event) =>
              updateIdentityDraft({ newPhoneNumber: event.target.value })
            }
          />
          {checkPhone && referencePlayers.isPending && <p className="rating-note" role="status">Đang kiểm tra 4 số cuối SĐT…</p>}
          {checkPhone && referencePlayers.isError && <p className="rating-note" role="status">Không kiểm tra được hồ sơ có cùng 4 số cuối SĐT.</p>}
          {phoneCandidates.length > 0 && (
            <div className="rating-note" role="status">
              <strong>Có hồ sơ trùng 4 số cuối SĐT (chưa xác nhận trùng số điện thoại).</strong>
              <ul>{phoneCandidates.map(candidate => <li key={candidate.id}>{playerIdentityLabel(candidate)}</li>)}</ul>
              Kiểm tra trước khi lưu. Không tự động gộp hồ sơ.
            </div>
          )}
          {player.phoneLast4 != null && (
            <label className="rating-note">
              <input
                type="checkbox"
                checked={identityDraft.clearPhoneNumber}
                disabled={identityUpdate.isPending}
                onChange={(event) =>
                  updateIdentityDraft({ clearPhoneNumber: event.target.checked })
                }
              />
              {' '}Xóa số điện thoại hiện tại
            </label>
          )}
          <button
            disabled={
              identityUpdate.isPending ||
              identityDraft.displayName.trim().length === 0
            }
          >
            {identityUpdate.isPending ? 'Đang lưu…' : 'Lưu thông tin'}
          </button>
        </form>
        {identityUpdate.isSuccess && (
          <p className="player-success" role="status">
            Đã cập nhật thông tin người chơi.
          </p>
        )}
        {identityUpdate.isError && (
          <p className="player-error" role="alert">
            {identityUpdate.error instanceof HttpError
              ? identityUpdate.error.message
              : 'Không thể cập nhật thông tin người chơi.'}
          </p>
        )}
      </CollapsibleSection>

        <div className="player-detail-grid">
          <CollapsibleSection className="player-panel" labelledBy="profile-title" label="Trình độ do người tổ chức đánh giá"
        heading={<h2 id="profile-title">Trình độ do người tổ chức đánh giá</h2>}>

            <dl className="player-details">
              <div><dt>Môn</dt><dd>{sportLabel('BADMINTON')}</dd></div>
              <div><dt>Trình hiện tại</dt><dd>{skillLevelLabel(currentSkill)}</dd></div>
            </dl>

            <form className="skill-form" onSubmit={submitSkill}>
              <label htmlFor="skill-level">Thay đổi trình độ</label>
              <select
                id="skill-level"
                value={selectedSkill}
                disabled={skillUpdate.isPending || skillUpdate.outcomeUnknown}
                onChange={(event) => {
                  setSkillEdit({
                    baseSkill: currentSkill,
                    selectedSkill: event.target.value as SkillLevel,
                  })
                  setRecalibrateRating(false)
                  skillUpdate.clearFeedback()
                }}
              >
                {!assessed && <option value="" disabled>Chưa xác định</option>}
                {PLAYER_SKILL_LEVELS.map((level) => (
                  <option key={level} value={level}>{skillLevelLabel(level)}</option>
                ))}
              </select>
              {rating?.ratingBasis === 'PERSISTED' ? (
                <label className="rating-note">
                  <input
                    type="checkbox"
                    checked={recalibrateRating}
                    disabled={skillUpdate.isPending || skillUpdate.outcomeUnknown}
                    onChange={(event) =>
                      setRecalibrateRating(event.target.checked)}
                  />
                  {' '}Hiệu chỉnh điểm xếp hạng theo trình mới
                  {selectedSkill !== '' && (
                    <> ({formatPlayerRating(rating.ratingValue)}
                    {' → '}
                    {formatPlayerRating(BADMINTON_INITIAL_RATING[selectedSkill])})</>
                  )}
                </label>
              ) : (
                <p className="rating-note">
                  {assessed ? 'Người chơi chưa có điểm đã học từ trận đấu. Khi đổi trình, điểm khởi tạo sẽ tự đổi theo trình mới.' : 'Chưa xác định trình. Chưa có điểm xếp hạng.'}
                </p>
              )}
              <button
                disabled={
                  selectedSkill === '' ||
                  selectedSkill === currentSkill ||
                  skillUpdate.isPending ||
                  skillUpdate.outcomeUnknown
                }
              >
                {skillUpdate.isPending ? 'Đang cập nhật…' : 'Lưu trình độ'}
              </button>
            </form>

            {skillUpdate.successMessage !== null && (
              <p className="player-success" role="status">
                {skillUpdate.successMessage}
              </p>
            )}
            {skillUpdate.errorMessage !== null && (
              <div className="player-error scoped-player-error" role="alert">
                <p>{skillUpdate.errorMessage}</p>
                {skillUpdate.outcomeUnknown && (
                  <button
                    type="button"
                    disabled={skillUpdate.isPending}
                    onClick={() => void skillUpdate.checkUnknownOutcome()}
                  >
                    Kiểm tra lại dữ liệu
                  </button>
                )}
              </div>
            )}
          </CollapsibleSection>

          <CollapsibleSection className="player-panel" labelledBy="rating-title" label="Điểm xếp hạng hiện tại"
        heading={<h2 id="rating-title">Điểm xếp hạng hiện tại</h2>}>

            {rating == null ? <p className="player-state">Chưa có điểm xếp hạng.</p> : <>
            <p className="rating-value">
              {formatPlayerRating(rating.ratingValue)}
            </p>
            <dl className="player-details">
              <div>
                <dt>Độ bất định</dt>
                <dd>{formatPlayerRating(rating.uncertainty)}</dd>
              </div>
              <div>
                <dt>Số trận</dt>
                <dd>{ratedMatchesLabel(rating.ratedMatches)}</dd>
              </div>
              <div>
                <dt>Nguồn điểm xếp hạng</dt>
                <dd>{ratingBasisLabel(rating.ratingBasis)}</dd>
              </div>
              {rating.ratingAlgorithmVersion !== null && (
                <div>
                  <dt>Phiên bản thuật toán xếp hạng</dt>
                  <dd>{rating.ratingAlgorithmVersion}</dd>
                </div>
              )}
            </dl>
            <p className="rating-note">
              Điểm xếp hạng có thể cập nhật sau khi hệ thống xử lý kết quả trận.
              Nếu chọn hiệu chỉnh, điểm hiện tại được đưa về prior của trình mới,
              độ bất định được mở lại để hệ thống học nhanh hơn; số trận và lịch
              sử kết quả không bị xóa.
            </p>
            </>}
          </CollapsibleSection>
        </div>

      {profile !== undefined && rating != null && (
        <CollapsibleSection className="player-panel player-rating-history" labelledBy="rating-history-title" label="Lịch sử điểm xếp hạng"
        heading={<h2 id="rating-history-title">Lịch sử điểm xếp hạng</h2>}>

          <p className="rating-note">
            Lịch sử này ghi lại thay đổi điểm xếp hạng sau các trận đã được hệ
            thống xử lý. Điểm xếp hạng có thể được cập nhật sau thời điểm trận
            đấu kết thúc.
          </p>

          {ratingHistoryQuery.isPending ? (
            <p className="player-state">Đang tải lịch sử điểm xếp hạng...</p>
          ) : ratingHistoryQuery.isError ? (
            <div className="player-error scoped-player-error" role="alert">
              <p>Không thể tải lịch sử điểm xếp hạng.</p>
              <button
                type="button"
                onClick={() => void ratingHistoryQuery.refetch()}
              >
                Thử lại
              </button>
            </div>
          ) : ratingHistoryQuery.data.events.length === 0 ? (
            <p className="player-state">
              Chưa có trận nào được tính điểm xếp hạng.
            </p>
          ) : (
            <>
              <p className="rating-note">
                Độ bất định thể hiện mức độ hệ thống chưa chắc chắn về trình độ
                của người chơi. Giá trị càng thấp, hệ thống càng chắc chắn hơn
                về điểm xếp hạng hiện tại; giá trị này thường giảm khi có thêm
                kết quả trận đấu, dù thắng hay thua.
              </p>
              <ol
                className="rating-history-list"
                aria-label="Các thay đổi điểm xếp hạng"
              >
                {ratingHistoryQuery.data.events.map((historyEvent) => (
                  <li
                    className="rating-history-entry"
                    key={`${historyEvent.matchId}-${historyEvent.resultVersion}`}
                  >
                    <div className="rating-history-entry-header">
                      <time dateTime={historyEvent.matchCompletedAt}>
                        {formatVietnamDateTime(historyEvent.matchCompletedAt)}
                      </time>
                      <strong
                        className={`rating-outcome rating-outcome-${historyEvent.outcome.toLowerCase()}`}
                      >
                        {ratingOutcomeLabel(historyEvent.outcome)}
                      </strong>
                    </div>
                    <dl className="rating-history-details">
                      <div>
                        <dt>Điểm xếp hạng</dt>
                        <dd>
                          {`${formatPlayerRating(historyEvent.beforeRatingValue)} → ${formatPlayerRating(historyEvent.afterRatingValue)}`}
                        </dd>
                      </div>
                      <div>
                        <dt>Thay đổi điểm xếp hạng</dt>
                        <dd>
                          {formatPlayerRatingDelta(
                            historyEvent.beforeRatingValue,
                            historyEvent.afterRatingValue,
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt>Độ bất định</dt>
                        <dd>
                          {`${formatPlayerRating(historyEvent.beforeUncertainty)} → ${formatPlayerRating(historyEvent.afterUncertainty)}`}
                        </dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ol>
            </>
          )}
        </CollapsibleSection>
      )}
    </main>
  )
}

function PlayerDetailFailure({
  message,
  retry,
}: {
  readonly message: string
  readonly retry?: () => void
}) {
  return (
    <main className="player-management">
      <section className="player-panel player-state player-error" role="alert">
        <p>{message}</p>
        {retry !== undefined && <button onClick={retry}>Thử lại</button>}
        <Link to="/players">Về danh sách người chơi</Link>
      </section>
    </main>
  )
}
