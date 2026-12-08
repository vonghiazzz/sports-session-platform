export type UUID = string
export type ISOInstant = string

export type SportCode = 'BADMINTON'
export type MatchFormat = 'DOUBLES'
export type SessionStatus = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'
export type ParticipantStatus =
  | 'REGISTERED'
  | 'WAITING'
  | 'PLAYING'
  | 'PAUSED'
  | 'LEFT'
export type SessionCourtStatus = 'AVAILABLE' | 'PLAYING' | 'UNAVAILABLE'
export type SkillLevel =
  | 'NEWBIE'
  | 'WEAK_MINUS'
  | 'WEAK'
  | 'WEAK_PLUS'
  | 'LOWER_INTERMEDIATE_MINUS'
  | 'LOWER_INTERMEDIATE'
  | 'LOWER_INTERMEDIATE_PLUS'
  | 'INTERMEDIATE_MINUS'
  | 'INTERMEDIATE'
  | 'INTERMEDIATE_PLUS'
  | 'UPPER_INTERMEDIATE'
  | 'GOOD_MINUS'
  | 'GOOD'
  | 'GOOD_PLUS'
export type MatchStatus = 'CREATED' | 'PLAYING' | 'COMPLETED' | 'CANCELLED'
export type MatchSource = 'MANUAL' | 'RECOMMENDATION' | 'MODIFIED_RECOMMENDATION'
export type TeamSide = 'A' | 'B'
export type MatchPlanStatus = 'PLANNED' | 'QUEUED' | 'STARTED' | 'CANCELLED'
export type PlayerRatingBasis = 'INITIAL_PRIOR' | 'PERSISTED'

export interface SessionResponse {
  readonly id: UUID
  readonly venueId: UUID
  readonly title: string
  readonly sport: SportCode
  readonly matchFormat: MatchFormat
  readonly plannedStartAt: ISOInstant
  readonly plannedEndAt: ISOInstant
  readonly status: SessionStatus
  readonly startedAt: ISOInstant | null
  readonly completedAt: ISOInstant | null
  readonly cancelledAt: ISOInstant | null
  readonly version: number
  readonly createdAt: ISOInstant
  readonly updatedAt: ISOInstant
}

export interface VenueResponse {
  readonly id: UUID
  readonly name: string
  readonly locationText: string | null
  readonly active: boolean
  readonly createdAt: ISOInstant
  readonly updatedAt: ISOInstant
}

export interface SessionParticipantResponse {
  readonly id: UUID
  readonly sessionId: UUID
  readonly playerId: UUID
  readonly participantCode: number
  readonly buddyPairId: UUID | null
  readonly status: ParticipantStatus
  readonly joinedAt: ISOInstant
  readonly checkedInAt: ISOInstant | null
  readonly waitingSince: ISOInstant | null
  readonly pausedAt: ISOInstant | null
  readonly totalPausedSeconds: number
  readonly leftAt: ISOInstant | null
  readonly version: number
  readonly createdAt: ISOInstant
  readonly updatedAt: ISOInstant
}

export interface PlayerSessionAccessResponse {
  readonly sessionId: UUID
  readonly sessionParticipantId: UUID
  readonly playerDisplayName?: string
  readonly phoneLast4?: string | null
}

export interface PlayerSessionSnapshotSessionResponse {
  readonly id: UUID
  readonly title: string
  readonly status: SessionStatus
  readonly version: number
  readonly updatedAt: ISOInstant
}

export interface PlayerSessionSnapshotParticipantResponse {
  readonly id: UUID
  readonly participantCode: number
  readonly status: ParticipantStatus
  readonly playerDisplayName: string
  readonly phoneLast4: string | null
  readonly version: number
  readonly updatedAt: ISOInstant
}

export interface PlayerSessionSnapshotAssignmentResponse {
  readonly sessionParticipantId: UUID
  readonly participantCode: number
  readonly displayName: string
  readonly teamSide: TeamSide
  readonly teamSlot: number
}

export interface PlayerSessionSnapshotMatchResponse {
  readonly id: UUID
  readonly sessionCourtId: UUID
  readonly courtName: string
  readonly status: MatchStatus
  readonly participants: readonly PlayerSessionSnapshotAssignmentResponse[]
  readonly startedAt: ISOInstant | null
  readonly version: number
}

export interface PlayerSessionSnapshotMatchPlanResponse {
  readonly id: UUID
  readonly sessionCourtId: UUID
  readonly courtName: string
  readonly status: MatchPlanStatus
  readonly queuePosition: number | null
  readonly participants: readonly PlayerSessionSnapshotAssignmentResponse[]
  readonly version: number
  readonly updatedAt: ISOInstant
}

export interface PlayerSessionSnapshotResponse {
  readonly schemaVersion: number
  readonly snapshotAt: ISOInstant
  readonly session: PlayerSessionSnapshotSessionResponse
  readonly participant: PlayerSessionSnapshotParticipantResponse
  readonly activeMatch: PlayerSessionSnapshotMatchResponse | null
  readonly queuedMatchPlan: PlayerSessionSnapshotMatchPlanResponse | null
  readonly turnCall: TurnCallResponse | null
}

export type TurnCallStatus =
  | 'NOT_ACKNOWLEDGED'
  | 'ACKNOWLEDGED'
  | 'ARRIVED'
  | 'OVERDUE'
  | 'CANCELLED'

export interface TurnCallResponse {
  readonly id: UUID
  readonly matchId: UUID
  readonly sessionParticipantId: UUID
  readonly playerDisplayName: string
  readonly courtName: string | null
  readonly status: TurnCallStatus
  readonly createdAt: ISOInstant
  readonly acknowledgedAt: ISOInstant | null
  readonly arrivedAt: ISOInstant | null
  readonly expiresAt: ISOInstant
  readonly reminderCount: number
}

export interface PlayerPushSubscriptionRequest {
  readonly endpoint: string
  readonly keys: {
    readonly p256dh: string
    readonly auth: string
  }
}

export interface SessionParticipantPersonalAccessResponse {
  readonly sessionId: UUID
  readonly sessionParticipantId: UUID
  readonly personalAccessToken: UUID
}

export interface CreateBuddyPairRequest {
  readonly firstSessionParticipantId: UUID
  readonly secondSessionParticipantId: UUID
}

export interface BuddyPairResponse {
  readonly buddyPairId: UUID
  readonly sessionId: UUID
  readonly firstSessionParticipantId: UUID
  readonly secondSessionParticipantId: UUID
}

export interface PlayerSportProfileResponse {
  readonly id: UUID
  readonly sport: SportCode
  readonly skillLevel: SkillLevel
  readonly rating: PlayerRatingResponse
  readonly createdAt: ISOInstant
  readonly updatedAt: ISOInstant
}

export interface PlayerRatingResponse {
  readonly ratingValue: number
  readonly uncertainty: number
  readonly ratedMatches: number
  readonly ratingBasis: PlayerRatingBasis
  readonly ratingAlgorithmVersion: string | null
}

export interface PlayerResponse {
  readonly id: UUID
  readonly playerCode: string
  readonly displayName: string
  readonly phoneLast4?: string | null
  readonly sportProfiles: readonly PlayerSportProfileResponse[]
  readonly createdAt: ISOInstant
  readonly updatedAt: ISOInstant
}

export type PlayerRatingHistoryOutcome = 'WIN' | 'LOSS'

export interface PlayerRatingHistoryEventResponse {
  readonly matchId: UUID
  readonly matchCompletedAt: ISOInstant
  readonly outcome: PlayerRatingHistoryOutcome
  readonly beforeRatingValue: number
  readonly beforeUncertainty: number
  readonly afterRatingValue: number
  readonly afterUncertainty: number
  readonly resultVersion: number
  readonly algorithmVersion: string
  readonly createdAt: ISOInstant
}

export interface PlayerRatingHistoryResponse {
  readonly playerId: UUID
  readonly sport: SportCode
  readonly matchFormat: MatchFormat
  readonly events: readonly PlayerRatingHistoryEventResponse[]
}

export interface SessionCourtResponse {
  readonly id: UUID
  readonly sessionId: UUID
  readonly courtId: UUID
  readonly status: SessionCourtStatus
  readonly addedAt: ISOInstant
  readonly version: number
  readonly createdAt: ISOInstant
  readonly updatedAt: ISOInstant
}

export interface CourtResponse {
  readonly id: UUID
  readonly venueId: UUID
  readonly name: string
  readonly sport: SportCode
  readonly active: boolean
  readonly createdAt: ISOInstant
  readonly updatedAt: ISOInstant
}

export interface MatchParticipantResponse {
  readonly sessionParticipantId: UUID
  readonly teamSide: TeamSide
  readonly teamSlot: number
}

export interface MatchParticipantRequest {
  readonly sessionParticipantId: UUID
  readonly teamSide: TeamSide
  readonly teamSlot: number
}

export interface CreateManualMatchRequest {
  readonly sessionCourtId: UUID
  readonly participants: readonly MatchParticipantRequest[]
}

export interface CompleteMatchRequest {
  readonly winnerTeam: TeamSide
  readonly teamAScore: number | null
  readonly teamBScore: number | null
}

export interface ReplaceMatchParticipantRequest {
  readonly replacementSessionParticipantId: UUID
}

export interface MatchResponse {
  readonly id: UUID
  readonly sessionId: UUID
  readonly sessionCourtId: UUID
  readonly status: MatchStatus
  readonly source: MatchSource
  readonly winnerTeam: TeamSide | null
  readonly teamAScore: number | null
  readonly teamBScore: number | null
  readonly resultVersion: number
  readonly participants: readonly MatchParticipantResponse[]
  readonly createdAt: ISOInstant
  readonly startedAt: ISOInstant | null
  readonly completedAt: ISOInstant | null
  readonly cancelledAt: ISOInstant | null
  readonly updatedAt: ISOInstant
  readonly version: number
}

export interface MatchPlanParticipantResponse {
  readonly id: UUID
  readonly sessionParticipantId: UUID
  readonly teamSide: TeamSide
  readonly teamSlot: number
}

export interface MatchPlanParticipantRequest {
  readonly sessionParticipantId: UUID
  readonly teamSide: TeamSide
  readonly teamSlot: number
}

export interface MatchPlanResponse {
  readonly id: UUID
  readonly sessionId: UUID
  readonly sessionCourtId: UUID
  readonly source: MatchSource
  readonly status: MatchPlanStatus
  readonly queuePosition: number | null
  readonly startedMatchId: UUID | null
  readonly participants: readonly MatchPlanParticipantResponse[]
  readonly createdAt: ISOInstant
  readonly startedAt: ISOInstant | null
  readonly cancelledAt: ISOInstant | null
  readonly updatedAt: ISOInstant
  readonly version: number
}

export interface SaveMatchPlanRequest {
  readonly participants: readonly MatchPlanParticipantRequest[]
}

export interface MoveMatchPlanRequest {
  readonly targetSessionCourtId: UUID
}

export interface ReorderMatchPlanRequest {
  readonly targetPosition: number
}

export interface StartedMatchPlanResponse {
  readonly matchPlan: MatchPlanResponse
  readonly match: MatchResponse
}

export type MatchmakingGenerationOutcome = 'RECOMMENDED' | 'UNAVAILABLE'
export type MatchmakingUnavailableReason = 'INSUFFICIENT_ELIGIBLE_PLAYERS'
export type MatchmakingRatingBasis = 'PERSISTED' | 'INITIAL_PRIOR'

export interface MatchmakingPlayerResponse {
  readonly sessionParticipantId: UUID
  readonly playerId: UUID
  readonly teamSide: TeamSide
  readonly teamSlot: number
  readonly waitingSince: ISOInstant
  readonly waitingSeconds: number
  readonly sessionMatchesPlayed: number
  readonly ratingValue: number
  readonly uncertainty: number
  readonly ratedMatches: number
  readonly ratingBasis: MatchmakingRatingBasis
}

export interface MatchmakingTeamResponse {
  readonly slot1: MatchmakingPlayerResponse
  readonly slot2: MatchmakingPlayerResponse
}

interface MatchmakingGenerationBase {
  readonly algorithmVersion: string
  readonly evaluationTime: ISOInstant
  readonly sessionId: UUID
  readonly sessionCourtId: UUID
  readonly sportCode: SportCode
  readonly matchFormat: MatchFormat
  readonly eligiblePlayerCount: number
}

export type MatchmakingSelectionCriterion =
  | 'SKILL_LEVEL_SPREAD'
  | 'SESSION_MATCH_COUNT_FAIRNESS'
  | 'IMMEDIATE_QUARTET_REPEAT'
  | 'TEAMMATE_REPEAT'
  | 'OPPONENT_REPEAT'
  | 'RATING_DIFFERENCE'
  | 'WAITING_TIME'
  | 'DETERMINISTIC_TIE_BREAK'

export interface MatchmakingExplanationResponse {
  readonly explanationVersion: number
  readonly skillLevelSpread: number
  readonly sessionMatchCountSpread: number
  readonly selectedBuddyPairCount: number
  readonly immediateQuartetRepeat: boolean
  readonly teammateRepeatCount: number
  readonly opponentRepeatCount: number
  readonly ratingDifference: number
  readonly oldestWaitingSeconds: number
  readonly priorityOrder: readonly MatchmakingSelectionCriterion[]
}

export interface MatchRecommendationResponse
  extends MatchmakingGenerationBase {
  readonly outcome: 'RECOMMENDED'
  readonly teamA: MatchmakingTeamResponse
  readonly teamB: MatchmakingTeamResponse
  readonly teamARatingTotal: number
  readonly teamBRatingTotal: number
  readonly ratingDifference: number
  readonly immediateQuartetRepeat: boolean
  readonly teammateRepeatCount: number
  readonly opponentRepeatCount: number
  readonly oldestWaitingSince: ISOInstant
  readonly explanation: MatchmakingExplanationResponse
}

export interface MatchmakingUnavailableResponse
  extends MatchmakingGenerationBase {
  readonly outcome: 'UNAVAILABLE'
  readonly reason: MatchmakingUnavailableReason
}

export type MatchmakingGenerationResponse =
  | MatchRecommendationResponse
  | MatchmakingUnavailableResponse

export type GlobalMatchmakingUnavailableReason =
  | 'NO_ELIGIBLE_COURTS'
  | 'INSUFFICIENT_ELIGIBLE_PLAYERS'

export interface GlobalMatchmakingGenerationResponse {
  readonly outcome: MatchmakingGenerationOutcome
  readonly orchestrationVersion: string
  readonly selectionAlgorithmVersion: string
  readonly evaluationTime: ISOInstant
  readonly sessionId: UUID
  readonly initialEligiblePlayerCount: number
  readonly courtResults: readonly MatchmakingGenerationResponse[]
  readonly reason: GlobalMatchmakingUnavailableReason | null
}

export interface GlobalMatchmakingQueueRecommendationRequest {
  readonly sessionCourtId: UUID
  readonly assignments: readonly AcceptMatchmakingAssignmentRequest[]
}

export interface GlobalMatchmakingQueueRequest {
  readonly orchestrationVersion: string
  readonly selectionAlgorithmVersion: string
  readonly targetCourtIds: readonly UUID[]
  readonly recommendations: readonly GlobalMatchmakingQueueRecommendationRequest[]
}

export interface GlobalMatchmakingQueueResponse {
  readonly sessionId: UUID
  readonly orchestrationVersion: string
  readonly selectionAlgorithmVersion: string
  readonly createdPlans: readonly MatchPlanResponse[]
}

export interface AcceptMatchmakingAssignmentRequest {
  readonly sessionParticipantId: UUID
  readonly teamSide: TeamSide
  readonly teamSlot: number
}

export interface AcceptMatchmakingRecommendationRequest {
  readonly algorithmVersion: string
  readonly assignments: readonly AcceptMatchmakingAssignmentRequest[]
}

export interface ApiError {
  readonly timestamp: ISOInstant
  readonly status: number
  readonly error: string
  readonly message: string
  readonly path: string
  readonly fieldErrors: Readonly<Record<string, string>>
}

export interface CreateVenueRequest {
  readonly name: string
  readonly locationText: string | null
  readonly active: boolean
}

export interface CreateCourtRequest {
  readonly name: string
  readonly sport: SportCode
  readonly active: boolean
}

export interface CreatePlayerRequest {
  readonly displayName: string
  readonly sport: SportCode
  readonly skillLevel?: SkillLevel | null
}

export interface UpdatePlayerIdentityRequest {
  readonly displayName: string
  readonly newPhoneNumber: string | null
  readonly clearPhoneNumber: boolean
}

export interface SetPlayerPhoneNumberRequest {
  readonly phoneNumber: string
}

export interface UpdatePlayerSkillLevelRequest {
  readonly skillLevel: SkillLevel
  readonly recalibrateRating?: boolean
}

export interface SessionFinanceShuttleItemResponse {
  readonly id: UUID
  readonly name: string
  readonly quantity: number
  readonly unitPrice: number
  readonly usedPieces: number | null
  readonly piecesPerTube: number | null
  readonly openingPieces?: number | null
  readonly closingPieces?: number | null
  readonly totalCost: number
}

export interface SessionAuditEventResponse {
  readonly id: UUID
  readonly sessionId: UUID
  readonly action: string
  readonly entityType: string
  readonly entityId: UUID | null
  readonly actorType: string
  readonly actorRef: string | null
  readonly beforeState: Readonly<Record<string, unknown>> | null
  readonly afterState: Readonly<Record<string, unknown>> | null
  readonly occurredAt: ISOInstant
}

export type SessionFinancePaymentStatus = 'NOT_DUE' | 'UNPAID' | 'PARTIAL' | 'PAID'

export interface SessionFinanceParticipantPaymentResponse {
  readonly sessionParticipantId: UUID
  readonly participantCode: number
  readonly displayName: string
  readonly amountOwed: number
  readonly amountPaid: number
  readonly status: SessionFinancePaymentStatus
}

export interface SessionFinanceResponse {
  readonly sessionId: UUID
  readonly maleCount: number
  readonly maleFeePerPerson: number
  readonly maleRevenue: number
  readonly femaleCount: number
  readonly femaleFeePerPerson: number
  readonly femaleRevenue: number
  readonly participantRevenue: number
  readonly courtCount: number
  readonly courtHours: number
  readonly courtHourlyRate: number
  readonly courtCost: number
  readonly inventoryTrackingSupported?: boolean
  readonly shuttleItems: readonly SessionFinanceShuttleItemResponse[]
  readonly shuttleCost: number
  readonly totalExpense: number
  readonly netAmount: number
  readonly participantPayments?: readonly SessionFinanceParticipantPaymentResponse[]
  readonly totalOwed?: number
  readonly totalPaid?: number
  readonly outstandingAmount?: number
  readonly closed?: boolean
  readonly closedAt?: ISOInstant | null
  readonly createdAt: ISOInstant | null
  readonly updatedAt: ISOInstant | null
}

export interface SaveSessionFinanceShuttleItemRequest {
  readonly name: string
  readonly quantity: number
  readonly unitPrice: number
  readonly usedPieces: number | null
  readonly piecesPerTube: number | null
  readonly openingPieces?: number | null
  readonly closingPieces?: number | null
}

export interface SaveSessionFinanceParticipantPaymentRequest {
  readonly sessionParticipantId: UUID
  readonly amountOwed: number
  readonly amountPaid: number
}

export interface SaveSessionFinanceRequest {
  readonly maleCount: number
  readonly maleFeePerPerson: number
  readonly femaleCount: number
  readonly femaleFeePerPerson: number
  readonly courtCount: number
  readonly courtHours: number
  readonly courtHourlyRate: number
  readonly shuttleItems: readonly SaveSessionFinanceShuttleItemRequest[]
  readonly participantPayments?: readonly SaveSessionFinanceParticipantPaymentRequest[]
}

export interface CreateSessionRequest {
  readonly venueId: UUID
  readonly title: string
  readonly sport: SportCode
  readonly matchFormat: MatchFormat
  readonly plannedStartAt: ISOInstant
  readonly plannedEndAt: ISOInstant
}

export interface AddSessionCourtRequest {
  readonly courtId: UUID
}

export interface AddSessionParticipantRequest {
  readonly playerId: UUID
}


export interface ShuttleCatalogPresetResponse {
  readonly id: UUID
  readonly name: string
  readonly defaultTubePrice: number
  readonly defaultPiecesPerTube: number
  readonly active: boolean
  readonly createdAt: ISOInstant
  readonly updatedAt: ISOInstant
}

export interface SaveShuttleCatalogPresetRequest {
  readonly name: string
  readonly defaultTubePrice: number
  readonly defaultPiecesPerTube: number
  readonly active?: boolean
}
