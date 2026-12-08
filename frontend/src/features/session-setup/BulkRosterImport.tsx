import { useRef, useState } from 'react'
import type { PlayerResponse, SkillLevel } from '../../api/contracts'
import { setupPlayerEligible, type DraftPlayerRequest } from './draftWorkspace'
import { BADMINTON_SKILL_LEVELS } from '../../lib/badmintonSkillLevels'
import { playerIdentityLabel, playerPhoneLabel, possibleDuplicatePlayers } from '../../lib/playerIdentity'
import { skillLevelLabel } from '../../lib/presentation'
import { badmintonSkill, bulkRowError, BULK_ROSTER_LIMIT, candidateKey, duplicateBulkDecision, parseBulkRoster, type BulkRow } from './bulkRosterModel'

export function BulkRosterImport({ players, disabled, refreshPlayers, createPlayer, onSelect, onBusy, onDirtyChange }: {
  readonly players: readonly PlayerResponse[]
  readonly disabled: boolean
  readonly refreshPlayers: () => Promise<readonly PlayerResponse[] | null>
  readonly createPlayer: (request: DraftPlayerRequest) => Promise<PlayerResponse | null>
  readonly onSelect: (player: PlayerResponse) => boolean | void
  readonly onBusy: (busy: boolean) => void
  readonly onDirtyChange?: (dirty: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [rows, setRows] = useState<BulkRow[]>([])
  const [defaultSkill, setDefaultSkill] = useState<SkillLevel | ''>('')
  const [busy, setBusy] = useState(false)
  const [halted, setHalted] = useState(false)
  const [message, setMessage] = useState('')
  const guard = useRef(false)
  const locked = busy || disabled || halted
  const invalid = duplicateBulkDecision(rows) || rows.some(row => bulkRowError(row) !== null)
  const pending = rows.filter(row => !row.done && row.decision !== 'skip')
  const existingCount = pending.filter(row => row.decision.startsWith('id:')).length
  const newCount = pending.filter(row => row.decision === 'new').length

  function analyze() {
    if (locked) return
    const parsed = parseBulkRoster(text, players)
    if (!parsed.length || parsed.length > BULK_ROSTER_LIMIT) {
      setRows([])
      setMessage('Nhập từ 1 đến 100 người chơi, mỗi người một dòng.')
      return
    }
    setRows(parsed)
    onDirtyChange?.(true)
    setMessage('')
  }

  function patchRow(line: number, patch: Partial<Pick<BulkRow, 'decision' | 'skill'>>) {
    onDirtyChange?.(true)
    setRows(current => current.map(row => row.line === line ? { ...row, ...patch } : row))
  }

  async function apply() {
    if (locked || guard.current || invalid || !pending.length) return
    guard.current = true
    setBusy(true)
    onBusy(true)
    setMessage('Đang kiểm tra danh sách mới nhất…')
    try {
      const fresh = await refreshPlayers()
      if (fresh === null) {
        setMessage('Không thể làm mới danh sách. Chưa tạo hồ sơ; thử lại sau.')
        return
      }
      if (pending.some(row => candidateKey(possibleDuplicatePlayers(fresh, row.name)) !== candidateKey(row.candidates))) {
        setRows(parseBulkRoster(text, fresh))
        setMessage('Danh sách đã thay đổi. Kiểm tra lại các lựa chọn trước khi áp dụng.')
        return
      }
      let completed = 0
      for (const row of pending) {
        setMessage(`Đang thêm ${completed + 1}/${pending.length} người chơi…`)
        const player = row.decision === 'new'
          ? await createPlayer({ displayName: row.name, sport: 'BADMINTON', skillLevel: row.skill || null })
          : fresh.find(item => 'id:' + item.id === row.decision) ?? null
        if (player === null) {
          setHalted(true)
          setMessage(`Đã dừng tại dòng ${row.line} (${row.name}). ${completed} người đã xử lý được giữ lại. Kiểm tra danh sách trước khi tạo tiếp; không tự gửi lại yêu cầu.`)
          return
        }
        if (onSelect(player) === false) {
          setHalted(true)
          setMessage(`Không lưu được lựa chọn ở dòng ${row.line}. ${completed} dòng trước đã xử lý; kiểm tra bộ nhớ rồi mở lại bản nháp.`)
          return
        }
        setRows(current => current.map(item => item.line === row.line ? { ...item, done: true } : item))
        completed++
      }
      onDirtyChange?.(false)
      setMessage(`Đã chọn ${completed} người chơi từ danh sách. Kiểm tra mục Xem lại trước khi tạo phiên.`)
    } catch {
      setHalted(true)
      setMessage('Đã dừng vì không xác định được kết quả. Kiểm tra danh sách trước khi tạo tiếp; không tự gửi lại yêu cầu.')
    } finally {
      guard.current = false
      setBusy(false)
      onBusy(false)
    }
  }

  return (
    <div className="bulk-roster">
      <button type="button" className="draft-action draft-action-secondary draft-add-action" disabled={busy || disabled}
        aria-expanded={open} onClick={() => setOpen(value => !value)}>+ Thêm nhanh nhiều người chơi</button>
      {open && (
        <section className="bulk-roster-panel" aria-label="Thêm nhanh nhiều người chơi">
          <label className="setup-field">
            <span>Danh sách tên và trình độ (mỗi người một dòng)</span>
            <textarea rows={7} maxLength={20000} disabled={locked}
              value={text} placeholder={'1 Người chơi A Y\n2 Người chơi B TBY\n3 Người chơi C'}
              onChange={event => { setText(event.target.value); setRows([]); setMessage(''); onDirtyChange?.(Boolean(event.target.value.trim())) }} />
          </label>
          <p className="setup-note">Hỗ trợ số thứ tự, Y-/Y/Y+, TBY-/TBY/TBY+, TB-/TB/TB+, TBK (TB-Khá) và các trình hiện có. Không tự đổi trình của hồ sơ cũ. Danh sách chỉ được lưu vào nháp sau khi bấm thêm; văn bản chưa áp dụng chưa được lưu.</p>
          <button type="button" className="secondary-setup-button" disabled={locked || !text.trim()} onClick={analyze}>Kiểm tra danh sách</button>
          {rows.length > 0 && (
            <>
              <div className="bulk-roster-toolbar">
                <p>{rows.length} dòng · {existingCount} hồ sơ cũ · {newCount} tạo mới · {rows.filter(row => row.done).length} đã xử lý</p>
                <label className="setup-field">
                  <span>Trình mặc định cho người mới chưa ghi trình</span>
                  <select value={defaultSkill} disabled={locked} onChange={event => setDefaultSkill(event.target.value as SkillLevel | '')}>
                    <option value="">Chọn trình</option>
                    {BADMINTON_SKILL_LEVELS.map(level => <option key={level} value={level}>{skillLevelLabel(level)}</option>)}
                  </select>
                </label>
                <button type="button" className="secondary-setup-button" disabled={locked || !defaultSkill}
                  onClick={() => setRows(current => current.map(row => !row.done && row.decision === 'new' && !row.skill && !row.unknownSkill ? { ...row, skill: defaultSkill } : row))}>Áp dụng cho dòng thiếu trình</button>
              </div>
              <div className="bulk-roster-rows">
                {rows.map(row => {
                  const existing = row.candidates.find(player => 'id:' + player.id === row.decision)
                  const currentSkill = existing ? badmintonSkill(existing) : undefined
                  return (
                    <div className="bulk-roster-row" key={row.line}>
                      <div className="bulk-roster-name">
                        <strong>{row.line}. {row.name || '(Thiếu tên)'}</strong>
                        {row.done ? <small>Đã xử lý</small> : row.unknownSkill && !row.skill ? <small>Trình chưa hỗ trợ: {row.unknownSkill}</small> : <small>{row.skill ? skillLevelLabel(row.skill) : 'Chưa xác định'}</small>}
                      </div>
                      <label className="setup-field">
                        <span>Hồ sơ dòng {row.line}</span>
                        <select value={row.decision} disabled={locked || row.done} onChange={event => patchRow(row.line, { decision: event.target.value })}>
                          <option value="">Chọn cách xử lý</option>
                          {row.candidates.filter(setupPlayerEligible).map(player =>
                            <option key={player.id} value={'id:' + player.id}>{playerIdentityLabel(player)} · {playerPhoneLabel(player)} · {skillLevelLabel(badmintonSkill(player))}</option>
                          )}
                          <option value="new">{row.candidates.length ? 'Người khác — tạo hồ sơ mới' : 'Tạo hồ sơ mới'}</option>
                          <option value="skip">Bỏ qua</option>
                        </select>
                      </label>
                      {row.decision === 'new' ? (
                        <label className="setup-field">
                          <span>Trình dòng {row.line}</span>
                          <select value={row.skill} disabled={locked || row.done} onChange={event => patchRow(row.line, { skill: event.target.value as SkillLevel | '' })}>
                            <option value="">Chưa xác định</option>
                            {BADMINTON_SKILL_LEVELS.map(level => <option key={level} value={level}>{skillLevelLabel(level)}</option>)}
                          </select>
                        </label>
                      ) : existing ? <small>Giữ trình hiện tại: {skillLevelLabel(currentSkill)}{row.skill && row.skill !== currentSkill ? ' (khác trình nhập)' : ''}</small> : null}
                      {bulkRowError(row) && <small className="bulk-roster-warning">{bulkRowError(row)}</small>}
                    </div>
                  )
                })}
              </div>
              {duplicateBulkDecision(rows) && <p className="setup-error" role="alert">Có hồ sơ hoặc tên tạo mới bị lặp trong danh sách. Chọn hồ sơ khác hoặc bỏ qua dòng lặp.</p>}
              <button type="button" className="primary-setup-button" disabled={locked || invalid || !pending.length} onClick={() => void apply()}>
                {busy ? 'Đang xử lý…' : 'Thêm danh sách vào phiên'}
              </button>
            </>
          )}
          {message && <p className="setup-note" role="status">{message}</p>}
          {halted && <p className="setup-error" role="alert">Đợt nhập này đã khóa để tránh tạo trùng. Có thể hoàn tất phiên với người đã chọn hoặc kiểm tra hồ sơ và tải lại trang trước khi nhập đợt khác.</p>}
        </section>
      )}
    </div>
  )
}
