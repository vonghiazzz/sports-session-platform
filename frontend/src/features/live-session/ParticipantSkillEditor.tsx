import { useQueryClient } from '@tanstack/react-query'
import { useId, useRef, useState } from 'react'
import type { SkillLevel } from '../../api/contracts'
import { getPlayer } from '../../api/playerApi'
import { BADMINTON_SKILL_LEVELS } from '../../lib/badmintonSkillLevels'
import { skillLevelLabel } from '../../lib/presentation'
import { usePlayerSkillLevelUpdate } from '../player-management/usePlayerManagement'
import './ParticipantSkillEditor.css'

export function ParticipantSkillEditor({ playerId, currentSkill, disabled }: {
  readonly playerId: string
  readonly currentSkill: SkillLevel | null
  readonly disabled: boolean
}) {
  const selectId = useId()
  const queryClient = useQueryClient()
  const action = usePlayerSkillLevelUpdate(playerId)
  const [edit, setEdit] = useState<{ base: SkillLevel | null; value: SkillLevel | '' } | null>(null)
  const [saving, setSaving] = useState(false)
  const [preflightError, setPreflightError] = useState('')
  const guard = useRef(false)
  const busy = saving || action.isPending
  const stale = edit !== null && edit.base !== currentSkill
  const blocked = disabled || busy || action.outcomeUnknown
  const known = currentSkill !== null && BADMINTON_SKILL_LEVELS.some(level => level === currentSkill)

  async function save() {
    if (guard.current || blocked || stale || !edit || !edit.value || edit.value === currentSkill
      || !BADMINTON_SKILL_LEVELS.some(level => level === edit.value)) return
    guard.current = true
    setSaving(true)
    setPreflightError('')
    try {
      try {
        const fresh = await getPlayer(playerId)
        if (fresh.id !== playerId || !Array.isArray(fresh.sportProfiles)) throw new Error('Invalid Player read')
        const profiles = fresh.sportProfiles.filter(p => p.sport === 'BADMINTON')
        const profile = profiles[0]
        if (profiles.length > 1 || (profile && !BADMINTON_SKILL_LEVELS.some(level => level === profile.skillLevel))) throw new Error('Invalid skill profile')
        const actualSkill = profile ? profile.skillLevel : null
        if (actualSkill !== edit.base) {
          setPreflightError('Trình hiện tại đã thay đổi. Hủy và mở lại sau khi làm mới.')
          void queryClient.invalidateQueries({ queryKey: ['players'] })
          return
        }
      } catch {
        setPreflightError('Không thể kiểm tra trình hiện tại. Chưa gửi yêu cầu lưu; có thể thử lại.')
        return
      }
      await action.update('BADMINTON', edit.value, false)
    } finally {
      guard.current = false
      setSaving(false)
    }
  }

  return <div className="participant-skill-editor">
    {!edit ? <button type="button" className="secondary-action-button" disabled={blocked}
      onClick={() => { action.clearFeedback(); setPreflightError(''); setEdit({ base: currentSkill, value: known ? currentSkill ?? '' : '' }) }}>
      {known ? 'Sửa trình' : 'Chọn trình'}
    </button> : <div className="participant-skill-form">
      <label htmlFor={selectId}>Trình độ</label>
      <select id={selectId} value={edit.value} disabled={blocked || stale}
        onChange={event => { action.clearFeedback(); setPreflightError(''); setEdit({ ...edit, value: event.target.value as SkillLevel | '' }) }}>
        {!known && <option value="">Chưa xác định</option>}
        {BADMINTON_SKILL_LEVELS.map(level => <option key={level} value={level}>{skillLevelLabel(level)}</option>)}
      </select>
      <div className="participant-skill-buttons">
        <button type="button" className="primary-action-button" disabled={blocked || stale || !edit.value || edit.value === currentSkill}
          onClick={() => void save()}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
        <button type="button" className="secondary-action-button" disabled={busy || action.outcomeUnknown}
          onClick={() => { action.clearFeedback(); setPreflightError(''); setEdit(null) }}>Hủy</button>
      </div>
      {stale && !action.successMessage && <p role="status">Trình hiện tại đã thay đổi. Hủy và mở lại để kiểm tra.</p>}
      {action.successMessage && <p role="status">{action.successMessage}</p>}
    </div>}
    {disabled && <small>Chờ trận kết thúc để sửa trình.</small>}
    {preflightError && <p role="alert">{preflightError}</p>}
    {action.errorMessage && <div role="alert">
      <p>{action.errorMessage}</p>
      {action.outcomeUnknown && <button type="button" className="secondary-action-button" disabled={busy}
        onClick={() => void action.checkUnknownOutcome()}>Kiểm tra lại dữ liệu</button>}
    </div>}
  </div>
}
