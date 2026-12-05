import type {
  BuddyPairResponse,
  CompleteMatchRequest,
  CourtResponse,
  CreateBuddyPairRequest,
  CreateManualMatchRequest,
  MatchResponse,
  ReplaceMatchParticipantRequest,
  PlayerResponse,
  SessionCourtResponse,
  SessionParticipantPersonalAccessResponse,
  SessionParticipantResponse,
  SessionResponse,
  VenueResponse,
  TurnCallResponse,
} from './contracts'
import {
  deleteWithoutResponse,
  getJson,
  postJson,
  postJsonWithBody,
} from './http'

function segment(value: string): string {
  return encodeURIComponent(value)
}

export function getSessionTurnCalls(
  sessionId: string,
  signal?: AbortSignal,
): Promise<readonly TurnCallResponse[]> {
  return getJson(`/api/sessions/${segment(sessionId)}/turn-calls`, signal)
}

export function resendTurnCall(
  sessionId: string,
  turnCallId: string,
  expectedExpiresAt: string,
): Promise<TurnCallResponse> {
  return postJsonWithBody(
    `/api/sessions/${segment(sessionId)}/turn-calls/${segment(turnCallId)}/resend`,
    { expectedExpiresAt },
  )
}

export function markTurnCallArrived(
  sessionId: string,
  turnCallId: string,
): Promise<TurnCallResponse> {
  return postJson(
    `/api/sessions/${segment(sessionId)}/turn-calls/${segment(turnCallId)}/arrive`,
  )
}

export function getSession(
  sessionId: string,
  signal?: AbortSignal,
): Promise<SessionResponse> {
  return getJson(`/api/sessions/${segment(sessionId)}`, signal)
}

export function getVenue(
  venueId: string,
  signal?: AbortSignal,
): Promise<VenueResponse> {
  return getJson(`/api/venues/${segment(venueId)}`, signal)
}

export function getSessionCourts(
  sessionId: string,
  signal?: AbortSignal,
): Promise<readonly SessionCourtResponse[]> {
  return getJson(`/api/sessions/${segment(sessionId)}/courts`, signal)
}

export function getVenueCourts(
  venueId: string,
  signal?: AbortSignal,
): Promise<readonly CourtResponse[]> {
  return getJson(`/api/venues/${segment(venueId)}/courts`, signal)
}

export function getSessionParticipants(
  sessionId: string,
  signal?: AbortSignal,
): Promise<readonly SessionParticipantResponse[]> {
  return getJson(`/api/sessions/${segment(sessionId)}/participants`, signal)
}

export function getSessionParticipantPersonalAccess(
  sessionId: string,
  sessionParticipantId: string,
): Promise<SessionParticipantPersonalAccessResponse> {
  return getJson(
    `/api/sessions/${segment(sessionId)}/participants/${segment(sessionParticipantId)}/personal-access`,
  )
}

export function createBuddyPair(
  sessionId: string,
  firstSessionParticipantId: string,
  secondSessionParticipantId: string,
): Promise<BuddyPairResponse> {
  const request: CreateBuddyPairRequest = {
    firstSessionParticipantId,
    secondSessionParticipantId,
  }
  return postJsonWithBody(
    `/api/sessions/${segment(sessionId)}/buddy-pairs`,
    request,
  )
}

export function removeBuddyPair(
  sessionId: string,
  buddyPairId: string,
): Promise<void> {
  return deleteWithoutResponse(
    `/api/sessions/${segment(sessionId)}/buddy-pairs/${segment(buddyPairId)}`,
  )
}

export function getPlayers(
  signal?: AbortSignal,
): Promise<readonly PlayerResponse[]> {
  return getJson('/api/players', signal)
}

export function getSessionMatches(
  sessionId: string,
  signal?: AbortSignal,
): Promise<readonly MatchResponse[]> {
  return getJson(`/api/sessions/${segment(sessionId)}/matches`, signal)
}

export function completeSession(sessionId: string): Promise<SessionResponse> {
  return postJson(`/api/sessions/${segment(sessionId)}/complete`)
}

export function cancelSession(sessionId: string): Promise<SessionResponse> {
  return postJson(`/api/sessions/${segment(sessionId)}/cancel`)
}

export function createManualMatch(
  sessionId: string,
  request: CreateManualMatchRequest,
): Promise<MatchResponse> {
  return postJsonWithBody(
    `/api/sessions/${segment(sessionId)}/matches`,
    request,
  )
}

export function startMatch(matchId: string): Promise<MatchResponse> {
  return postJson(`/api/matches/${segment(matchId)}/start`)
}

export function completeMatch(
  matchId: string,
  request: CompleteMatchRequest,
): Promise<MatchResponse> {
  return postJsonWithBody(`/api/matches/${segment(matchId)}/complete`, request)
}

export function cancelMatch(matchId: string): Promise<MatchResponse> {
  return postJson(`/api/matches/${segment(matchId)}/cancel`)
}

export function replaceMatchParticipant(
  matchId: string,
  sessionParticipantId: string,
  request: ReplaceMatchParticipantRequest,
): Promise<MatchResponse> {
  return postJsonWithBody(
    `/api/matches/${segment(matchId)}/participants/${segment(sessionParticipantId)}/replace`,
    request,
  )
}

function participantActionPath(
  sessionId: string,
  sessionParticipantId: string,
  action: 'check-in' | 'pause' | 'resume' | 'leave',
): string {
  return `/api/sessions/${segment(sessionId)}/participants/${segment(sessionParticipantId)}/${action}`
}

export function checkInParticipant(
  sessionId: string,
  sessionParticipantId: string,
): Promise<SessionParticipantResponse> {
  return postJson(
    participantActionPath(sessionId, sessionParticipantId, 'check-in'),
  )
}

export function pauseParticipant(
  sessionId: string,
  sessionParticipantId: string,
): Promise<SessionParticipantResponse> {
  return postJson(
    participantActionPath(sessionId, sessionParticipantId, 'pause'),
  )
}

export function resumeParticipant(
  sessionId: string,
  sessionParticipantId: string,
): Promise<SessionParticipantResponse> {
  return postJson(
    participantActionPath(sessionId, sessionParticipantId, 'resume'),
  )
}

export function leaveParticipant(
  sessionId: string,
  sessionParticipantId: string,
): Promise<SessionParticipantResponse> {
  return postJson(
    participantActionPath(sessionId, sessionParticipantId, 'leave'),
  )
}

function courtActionPath(
  sessionId: string,
  sessionCourtId: string,
  action: 'disable' | 'enable',
): string {
  return `/api/sessions/${segment(sessionId)}/courts/${segment(sessionCourtId)}/${action}`
}

export function disableSessionCourt(
  sessionId: string,
  sessionCourtId: string,
): Promise<SessionCourtResponse> {
  return postJson(courtActionPath(sessionId, sessionCourtId, 'disable'))
}

export function enableSessionCourt(
  sessionId: string,
  sessionCourtId: string,
): Promise<SessionCourtResponse> {
  return postJson(courtActionPath(sessionId, sessionCourtId, 'enable'))
}
