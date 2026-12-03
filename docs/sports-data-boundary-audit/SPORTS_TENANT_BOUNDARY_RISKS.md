# Sports Tenant Boundary Risks — TEAM B

**Baseline:** main@d52adf6eafb76027a32e5c1238024e48305f452f  
**Audit type:** Source/migration review only. No production data or deployment access.

## 1. Executive conclusion

**VERIFIED:** Current Sports persistence is a single global data model. No Workspace/tenant owner key exists on Player, Venue, Session, Court, PlayerRating, Finance, TurnCall, Push or SessionAudit.

**VERIFIED:** Several relationships are enforced only in application code rather than by composite database constraints.

**UNKNOWN:** Actual production ownership, Player overlap, cross-Host access patterns, row counts and duplicate populations.

**INFERRED:** Multi-tenant isolation cannot safely be introduced by adding a Workspace ID to Session alone. Player/Rating, Venue/Court, Finance, Audit, capability tokens, Match/MatchPlan and notification records all require a consistent ownership and history strategy.

## 2. Risk register

| ID | Priority | Finding | Status | Evidence | Consequence |
|---|---|---|---|---|---|
| TBR-01 | P0 | No explicit Workspace/owner key on business roots | VERIFIED | V1–V18; PlayerEntity, VenueEntity, SessionEntity | No reliable tenant filter or owner attribution |
| TBR-02 | P0 | Player is global and may be referenced by many Sessions | VERIFIED relationship / actual overlap UNKNOWN | V2; PlayerRepository; SessionParticipantRepository | One Player/Rating may span future Workspaces |
| TBR-03 | P0 | Global PlayerRating and unowned RatingAdjustment | VERIFIED | V4, V9.1; Rating entities/adapters | Rating history cannot be copied or split blindly |
| TBR-04 | P0 | V11 global unique non-null phone index | VERIFIED | V11:1-13 | Blocks duplicate phone values across different future Workspaces |
| TBR-05 | P0 | Venue and Session owner are not persisted | VERIFIED | V1, V2; VenueService; SessionService | Cannot infer Venue owner or Session owner from current rows |
| TBR-06 | P1 | SessionCourt has independent Session/Court FKs | VERIFIED | V2:120-142 | Database does not enforce Court belongs to Session Venue |
| TBR-07 | P1 | Match has independent Session/SessionCourt FKs | VERIFIED | V3:17-20 | Database does not enforce SessionCourt belongs to Match Session |
| TBR-08 | P1 | MatchParticipant has independent Match/SessionParticipant FKs | VERIFIED | V3:110-113 | DB does not prove participant belongs to Match Session |
| TBR-09 | P1 | MatchPlan has stronger composite Session FKs | VERIFIED | V5:20-27, 64-85 | Preserve this existing integrity pattern; do not regress |
| TBR-10 | P1 | Finance and Audit inherit Session but have no Workspace key | VERIFIED | V13, V15, V16 | Must partition only after Session owner is confirmed |
| TBR-11 | P1 | SessionAudit actor is free text and coverage is partial | VERIFIED | V15, V16 | Historical operator attribution may be incomplete |
| TBR-12 | P1 | Raw Player capability token stored in SessionParticipant | VERIFIED | V8:1-11; SessionParticipantEntity | Token is a bearer secret, not Player identity |
| TBR-13 | P1 | TurnCall independent FKs and one generation per Match/participant | VERIFIED | V10.1:1-47 | Call lifecycle/resend needs cross-team schema coordination |
| TBR-14 | P1 | Push subscription stores endpoint and key material | VERIFIED | V10:1-24; PlayerPushSubscriptionEntity | Must preserve private credential handling and participant ownership |
| TBR-15 | P1 | Global mutable Shuttle preset catalog | VERIFIED | V17:1-13; ShuttleCatalogPresetController | No Workspace scope or system/custom distinction exists today |
| TBR-16 | P1 | No Spring Security starter in backend dependency list | VERIFIED | backend/pom.xml:55-72 | Do not assume an application-level authenticated Workspace principal |
| TBR-17 | P1 | Host API signatures are Session/Resource UUID scoped | VERIFIED | SessionController, MatchController, FinanceController | UUID is resource selection, not proof of Workspace membership |
| TBR-18 | P2 | Host/Player SSE brokers are in-memory maps | VERIFIED | HostSessionRealtimeBroker, PlayerSessionRealtimeBroker | Not durable cross-instance event history |
| TBR-19 | P2 | Player/Rating/Venue mutations lack V15 SessionAudit coverage | VERIFIED | V15 trigger list | Ownership change history may not exist in current audit log |
| TBR-20 | P2 | Session deletion cascades audit and finance children | VERIFIED | V13, V15, V16 | Deletion can remove operational/financial history |

## 3. Identity and ownership are different concepts

### 3.1 Player

- Player UUID identifies a global row, not a Workspace.
- PlayerCode is globally sequenced, not a tenant identifier.
- Phone is globally unique today but is not reliable identity proof.
- SessionParticipant is a Session-local participation record.
- A Player may have SessionParticipants in many Sessions.

**Decision for this audit:** Do not infer person identity, ownership or merge from phone, display name, PlayerCode or UUID.

### 3.2 Venue and Session

- Venue UUID identifies a Venue, not its owner.
- Court inherits Venue through venue_id.
- Session references Venue but does not persist Session owner.
- Session creator/Host identity is not a field in SessionEntity.

**Decision for this audit:** Do not infer Session owner from Venue owner or vice versa.

### 3.3 Player capability token

- V8 stores raw UUID token on SessionParticipant.
- Token resolves one SessionParticipant and grants Player capability routes.
- It is not a login identity, global Player identity or Workspace membership.
- It has no expiry/revocation columns in V8.

Never copy raw tokens into reports or migration artifacts.

## 4. Global lookup and authorization risks

**VERIFIED:**
- /api/players global search.
- /api/venues global list.
- /api/sessions global discovery list.
- /api/shuttle-presets global list/create/update.
- Rating repositories query Player IDs/Sport/Format.
- Finance and Audit routes accept Session ID.
- Player routes accept bearer token.
- TurnCall Host routes accept Session ID and TurnCall ID.

**UNKNOWN:** Whether an upstream proxy/hosting layer enforces trusted Host access. This audit did not inspect production gateway configuration. Backend pom.xml does not declare spring-boot-starter-security; rate-limit and security-header filters are not proof of Workspace authorization.

## 5. Partitionability assessment

| Resource | Candidate future boundary | Can partition now? | Required evidence |
|---|---|---|---|
| Player | Confirmed Session owner(s) across SessionParticipants | NO | Session ownership + multi-Workspace Player overlap |
| PlayerSportProfile | Local Player profile | NO | Player mapping + owner baseline |
| PlayerRating | Local Player/Sport/Format | NO | Rating replay baseline and Match history |
| RatingEvent | Match's confirmed Session + local PlayerRating | NO | Same-Player Match evidence and replay |
| RatingAdjustment | PlayerRating only today | NO | Actor/Workspace attribution or owner-attested baseline |
| Venue | External Venue owner attestation | NO | Legal/business owner evidence |
| Court | Venue owner | NO | Venue ownership |
| Session | External Host/business owner attestation | NO | Session owner evidence |
| SessionParticipant | Session | CONDITIONAL | Confirmed Session owner; preserve participant ID |
| SessionCourt | Session + Venue/Court relationship | CONDITIONAL | Confirmed Session and Venue owner path |
| Match | Session | CONDITIONAL | Session owner + FK consistency audit |
| MatchParticipant | Match/SessionParticipant | CONDITIONAL | Same-Session participant validation |
| MatchPlan | Session | CONDITIONAL | Existing composite Session keys |
| Finance | Session | CONDITIONAL | Session owner and settlement reconciliation |
| SessionAudit | Session | CONDITIONAL | Session owner and actor evidence |
| TurnCall | Match/SessionParticipant | CONDITIONAL | Team C final state and composite consistency |
| PlayerPushSubscription | SessionParticipant | CONDITIONAL | Secret-safe participant association |
| Capability token | SessionParticipant | ROTATE / REBIND REQUIRED | Token cutover and PWA communication |
| Shuttle preset | Current global catalog | NO | Product decision for system vs custom presets |

## 6. Data loss and migration hazards

1. Player split can change Player ID referenced by SessionParticipant; preserve participant and Match IDs.
2. Rating snapshot includes global history; do not copy to each Workspace.
3. RatingAdjustment lacks owner/actor context; do not fan out.
4. V11 phone uniqueness cannot be restored after duplicates exist without a resolution policy.
5. Finance payment rows depend on SessionParticipant ID; preserve the ID.
6. SessionAudit and Finance rows cascade on parent deletion.
7. Raw capability token snapshot restore can reactivate old bearer links; any future rollback must account for token revocation/rotation.
8. Push subscription secrets must remain private and must not be exported into audit artifacts.
9. Match/MatchParticipant/SessionCourt composite relationships need preflight; application checks do not replace database constraints.
10. Unresolved Session/Venue ownership must remain quarantined, not assigned by heuristic.

## 7. Required future preflight gates

No migration may be proposed for production until:
- Venue owner mapping is owner-confirmed.
- Session owner mapping is owner-confirmed.
- Player multi-Workspace overlap is quantified from an authorized snapshot.
- Rating replay feasibility and baseline coverage are reported.
- Finance totals/payment rows reconcile.
- SessionCourt/Match/MatchParticipant integrity anomalies are enumerated.
- Capability token and Push rebind plan is approved.
- V11 duplicate phone impact is quantified.
- Audit actor attribution gaps are documented.
- PM approves a forward-only DDL/backfill/rollback package.

## 8. Restrictions honored

- No source edits.
- No EOP source access or changes.
- No replacement IAM.
- No Workspace schema or V19.
- No production database access.
- No Team A/Team C branch edits.
- No merge or deployment.
