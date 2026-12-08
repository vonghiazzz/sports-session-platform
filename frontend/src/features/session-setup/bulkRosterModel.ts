import type { PlayerResponse, SkillLevel } from '../../api/contracts'
import { BADMINTON_SKILL_LEVELS } from '../../lib/badmintonSkillLevels'
import { normalizedIdentityName, possibleDuplicatePlayers } from '../../lib/playerIdentity'
import { skillLevelLabel } from '../../lib/presentation'
import { setupPlayerEligible } from './draftWorkspace'

export const BULK_ROSTER_LIMIT = 100
const aliases = new Map<string, SkillLevel>(BADMINTON_SKILL_LEVELS.map(level => [
  normalizedIdentityName(skillLevelLabel(level)), level,
]))
aliases.set('y', 'WEAK')
aliases.set('y-', 'WEAK_MINUS')
aliases.set('y+', 'WEAK_PLUS')
aliases.set('tbk', 'UPPER_INTERMEDIATE')

function normalizedRosterName(value: string): string {
  return value.trim().toLocaleLowerCase('vi-VN').normalize('NFC').replace(/\s+/g, ' ')
}

export type BulkRow = {
  readonly line: number
  readonly name: string
  readonly skill: SkillLevel | ''
  readonly unknownSkill: string
  readonly candidates: readonly PlayerResponse[]
  readonly decision: string
  readonly done: boolean
}

export function badmintonSkill(player: PlayerResponse) {
  return player.sportProfiles.find(profile => profile.sport === 'BADMINTON')?.skillLevel
}

export function parseBulkRoster(text: string, players: readonly PlayerResponse[]): BulkRow[] {
  const raw = text.split(/\r?\n/).flatMap((line, index) => {
    if (!line.trim()) return []
    const content = line.trim().replace(/^\d+(?:[.)-]\s*|\s+)/, '').trim()
    const words = content.split(/\s+/)
    let skill: SkillLevel | '' = ''
    let unknownSkill = ''
    // Keep multiword names intact. Only recognized skill suffixes or
    // unsupported skill-like tokens (e.g. Y++) are stripped.
    for (const count of [2, 1]) {
      if (words.length <= count) continue
      const token = words.slice(-count).join(' ')
      const key = normalizedIdentityName(token)
      const recognized = aliases.get(key)
      if (recognized) {
        skill = recognized
        words.splice(-count)
        break
      }
      if (count === 1 && /^(y|yeu|tby|tb|tbk|kha|niubi|newbie)[+-]{1,4}$/.test(key)) {
        unknownSkill = token
        words.pop()
        break
      }
    }
    return [{ line: index + 1, name: words.join(' '), skill, unknownSkill }]
  })
  const counts = new Map<string, number>()
  for (const row of raw) {
    const key = normalizedRosterName(row.name)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return raw.map(row => {
    const candidates = possibleDuplicatePlayers(players, row.name)
    const repeated = (counts.get(normalizedRosterName(row.name)) ?? 0) > 1
    const eligible = candidates.filter(setupPlayerEligible)
    const exactEligible = eligible.filter(player =>
      normalizedRosterName(player.displayName) === normalizedRosterName(row.name))
    const decision = repeated || !row.name || row.name.length > 120 || (Boolean(row.unknownSkill) && candidates.length > 0)
      ? ''
      : exactEligible.length === 1
        ? 'id:' + exactEligible[0].id
        : candidates.length === 0 ? 'new' : ''
    return { ...row, candidates, decision, done: false }
  })
}

export function bulkRowError(row: BulkRow): string | null {
  if (row.done || row.decision === 'skip') return null
  if (!row.name || row.name.length > 120) return 'Tên không hợp lệ.'
  if (row.decision === 'new') return row.unknownSkill && !row.skill ? 'Chọn trình hợp lệ cho hậu tố chưa hỗ trợ.' : null
  if (row.decision.startsWith('id:') && row.candidates.some(player =>
    'id:' + player.id === row.decision && setupPlayerEligible(player))) return null
  return 'Chọn hồ sơ, tạo mới hoặc bỏ qua.'
}

export function duplicateBulkDecision(rows: readonly BulkRow[]): boolean {
  const keys = new Set<string>()
  for (const row of rows) {
    if (row.decision === 'skip' || !row.decision) continue
    const key = row.decision === 'new' ? 'new:' + normalizedRosterName(row.name) : row.decision
    if (keys.has(key)) return true
    keys.add(key)
  }
  return false
}

export function candidateKey(players: readonly PlayerResponse[]): string {
  return JSON.stringify(players.map(player => [player.id, setupPlayerEligible(player), badmintonSkill(player) ?? null]).sort((a,b) => String(a[0]).localeCompare(String(b[0]))))
}
