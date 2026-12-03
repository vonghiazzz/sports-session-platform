import type { PlayerResponse } from '../../api/contracts'
import { playerIdentityLabel, playerPhoneLabel } from '../../lib/playerIdentity'
import './DuplicatePlayerNotice.css'

export function DuplicatePlayerNotice({ candidates, selected, canSelect, onSelect, confirmed, onConfirm, disabled }: {
  readonly candidates: readonly PlayerResponse[]
  readonly selected: (player: PlayerResponse) => boolean
  readonly canSelect: (player: PlayerResponse) => boolean
  readonly onSelect: (player: PlayerResponse) => void
  readonly confirmed: boolean
  readonly onConfirm: (checked: boolean) => void
  readonly disabled: boolean
}) {
  if (!candidates.length) return null
  return (
    <div className="duplicate-player-notice" role="group" aria-label="Hồ sơ có tên tương tự">
      <strong>Có người chơi trùng tên hoặc tên tương tự</strong>
      <p>Kiểm tra mã và 4 số cuối SĐT trước khi tạo hồ sơ mới.</p>
      <ul>
        {candidates.map(player => (
          <li key={player.id}>
            <div><strong>{playerIdentityLabel(player)}</strong><small>{playerPhoneLabel(player)}</small></div>
            {selected(player) ? <small>Đã có trong phiên / đã chọn</small> : canSelect(player) ? (
              <button type="button" disabled={disabled} onClick={() => onSelect(player)}>Dùng {player.playerCode}</button>
            ) : <small>Chưa có hồ sơ Cầu lông</small>}
          </li>
        ))}
      </ul>
      <label className="duplicate-player-confirm">
        <input type="checkbox" checked={confirmed} disabled={disabled}
          onChange={event => onConfirm(event.target.checked)} />
        <span>Đây là người khác, vẫn tạo hồ sơ mới</span>
      </label>
    </div>
  )
}
