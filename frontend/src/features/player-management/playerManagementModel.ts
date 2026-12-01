import type {
  PlayerRatingBasis,
  PlayerRatingHistoryOutcome,
  PlayerSportProfileResponse,
} from '../../api/contracts'
import { BADMINTON_SKILL_LEVELS } from '../../lib/badmintonSkillLevels'

export const PLAYER_SKILL_LEVELS = BADMINTON_SKILL_LEVELS

const ratingFormatter = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
})

export function normalizePlayerSearch(value: string): string {
  return value.trim()
}

export function formatPlayerRating(value: number): string {
  return ratingFormatter.format(value)
}

export function formatPlayerRatingDelta(
  beforeRatingValue: number,
  afterRatingValue: number,
): string {
  const delta = afterRatingValue - beforeRatingValue
  const normalizedDelta = delta === 0 ? 0 : delta
  const prefix = normalizedDelta > 0 ? '+' : ''
  return `${prefix}${formatPlayerRating(normalizedDelta)}`
}

export function ratingOutcomeLabel(
  outcome: PlayerRatingHistoryOutcome,
): string {
  return outcome === 'WIN' ? 'Thắng' : 'Thua'
}

export function ratedMatchesLabel(ratedMatches: number): string {
  if (ratedMatches === 0) {
    return 'Chưa có trận được tính điểm xếp hạng'
  }
  if (ratedMatches === 1) {
    return '1 trận đã tính điểm xếp hạng'
  }
  return `${ratedMatches} trận đã tính điểm xếp hạng`
}

export function ratingBasisLabel(basis: PlayerRatingBasis): string {
  return basis === 'INITIAL_PRIOR'
    ? 'Điểm khởi tạo theo trình độ người tổ chức đánh giá'
    : 'Điểm xếp hạng đã học từ kết quả thi đấu'
}

export function badmintonProfile(
  profiles: readonly PlayerSportProfileResponse[],
): PlayerSportProfileResponse | undefined {
  return profiles.find((profile) => profile.sport === 'BADMINTON')
}
