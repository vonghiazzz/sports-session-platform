# Sports Session & Player Management Platform — Project State

## Current verified checkpoint — 2026-12-02

This section supersedes the historical 2026-11-30 snapshot and next-work descriptions below. The original audit remains useful as historical context, not the current source of truth.

- Audited main: `dea4306ac6f50659f5321b6d3dcedba78ca72721` (PR [#29](https://github.com/vonghiazzz/sports-session-platform/pull/29), P1.4).
- Production release evidence in PR #29: Vercel READY, Render LIVE, Flyway V15, health 200, invalid-session audit endpoint expected 404. This is recorded release evidence, not a new live probe.
- P0.1–P0.5: implemented and merged; snapshot v2, Player/Host SSE, observability and isolated load harness.
- P1.1–P1.4: merged, including Host Control Center, fair-play analytics, reconnect/offline UX and session audit log.
- Runtime state remains REST/React Query and snapshot v2; SSE is post-commit invalidation, not a replacement for authoritative reads. Polling fallback remains.
- Audit log: transaction-local events; V15 migration; redaction of participant personal access token. The audit feature is not an authentication/authorization boundary.
- P2.1: PR [#30](https://github.com/vonghiazzz/sports-session-platform/pull/30) open at `892d4df174242ac120b71e9579fcb20907428291`; CI and Vercel status success; direct Preview smoke and merge/production verification still pending at this checkpoint. The v6 engine selection semantics are unchanged in that PR.
- Next: finish P2.1 release gate, then P2.2. See [optimization roadmap](./SPORTS_PLATFORM_OPTIMIZATION_PLAN.md) for authoritative task status.
- IAM integration remains a design unless implementation and enforcement are independently verified. See [IAM architecture](./IAM_INTEGRATION_ARCHITECTURE.md).


## 1. Snapshot

| Thuộc tính | Giá trị |
| --- | --- |
| Branch | `feature/host-live-session-ui-v1` |
| HEAD tại checkpoint audit | `67f1f698d0506e9e7c3567efe70813cbe1028c8b` (PUSH-09 base) |
| Ngày audit | 2026-11-30 |
| Backend | Java 25, Spring Boot 3.5.16, Maven, JPA, Bean Validation, Flyway 12.8.1 |
| Frontend | React 19, TypeScript 6, Vite 8, React Router 7, TanStack Query 5 |
| Database | PostgreSQL 18.4; Hibernate `ddl-auto=validate` |
| Migration head in source | V10.1 — Turn Call Runtime (live on staging; production untouched) |
| Deployment target | Backend: Render; Frontend: Vercel; Database: Supabase PostgreSQL |
| Deployment state | `PARTIALLY VERIFIED` — Render backend health 200; frontend production URL và Supabase chưa được xác minh độc lập |

Đây là living document canonical về trạng thái sản phẩm. Khi tài liệu và source khác nhau, ưu tiên `CODE → TEST → CONFIG → MIGRATION → CURRENT UI → docs/comments/assumptions` và cập nhật lại tài liệu.

## 2. Product Goal

Cung cấp một luồng vận hành phiên cầu lông đôi hoàn chỉnh: Host chuẩn bị dữ liệu, mở và điều hành Session, quản lý người/court, tạo hoặc nhận gợi ý trận, vận hành hàng đợi, giải quyết trận và kết thúc Session. Player có trang cá nhân chỉ đọc để theo dõi trạng thái hiện tại.

## 3. Architecture

### Backend

- Maven single-module, package-based modular monolith dưới base package `com.sportssession.platform`.
- Các module chính: `player`, `venue`, `session`, `match`, `matchplan`, `matchmaking`, `rating`, `shared`.
- Mỗi feature tách lớp `api`, `application`, `domain`, `infrastructure` khi phù hợp.
- Spring MVC REST, Bean Validation, transaction tại application service; domain giữ business invariant.
- Lỗi API được chuẩn hóa tập trung qua `shared.api.GlobalExceptionHandler`.

### Frontend

- React SPA với TypeScript, React Router và TanStack Query.
- Feature packages: `session-setup`, `live-session`, `check-in`, `player-session`, `player-management`.
- API client và DTO contract nằm trong `frontend/src/api`.
- Runtime query được polling; mutation invalidate/refetch dữ liệu có thẩm quyền từ backend, không tự suy diễn business state.
- Vite proxy `/api` đến `http://localhost:8080` trong môi trường development.

### Database

- PostgreSQL là nguồn dữ liệu bền vững; JPA mapping được kiểm tra với `ddl-auto=validate`.
- Flyway quản lý schema. V1–V10 đã áp dụng và bất biến. V10.1 bổ sung Turn Call runtime, được xác minh trên PostgreSQL Testcontainers và đã áp dụng V10 → V10.1 thành công ở staging.
- UUID là khóa định danh chính của các aggregate/runtime record; enum domain được lưu dưới dạng giá trị chuỗi theo schema hiện tại.

### Deployment

- Backend đã được xác minh phản hồi `200 {"status":"UP"}` tại `https://sports-session-platform-api.onrender.com/api/health` ngày 2026-09-22; free-tier cold start có thể làm phản hồi đầu tiên chậm.
- Frontend Vite SPA được cấu hình để chạy trên Vercel từ branch `main`, nhưng repository không chứa URL production chính xác nên deployment frontend chưa được xác minh trong checkpoint này. API base URL tiếp tục được cấu hình công khai qua `VITE_API_BASE_URL`.
- Production database target là Supabase PostgreSQL qua Session Pooler, SSL bắt buộc; chỉ backend nhận JDBC credentials. Health response hiện tại không tự chứng minh nhà cung cấp/kết nối database nên Supabase chưa được xác minh độc lập.
- Flyway tiếp tục là schema owner và áp dụng V1–V10.1 trên database trống; Hibernate chỉ validate schema.
- Hướng dẫn dashboard, biến môi trường, thứ tự triển khai và smoke test nằm tại [`docs/DEPLOYMENT.md`](DEPLOYMENT.md).
- Checklist cho Host chạy một phiên cầu lông đôi production nằm tại [`docs/UAT_CHECKLIST.md`](UAT_CHECKLIST.md).

### Runtime Data Flow

`React UI → /api qua Vite proxy → Controller → Application Service → Domain → Repository/JPA/JDBC → PostgreSQL`

TanStack Query giữ server state phía client. Session, Participants, Session Courts, Matches và MatchPlans được làm mới mỗi 5 giây; dữ liệu tham chiếu Player/Venue/physical Court không polling liên tục. Mutation dùng `retry: false`, sau thành công sẽ invalidate/refetch các query liên quan.

## 4. Domain Model

### Session

State machine đã xác thực:

`PLANNED → IN_PROGRESS → COMPLETED`

`PLANNED | IN_PROGRESS → CANCELLED`

Session chứa cấu hình venue, sport, match format, thời gian dự kiến và lifecycle timestamps. Luồng hiện tại chỉ hỗ trợ `BADMINTON` + `DOUBLES`.

### SessionParticipant

Các trạng thái hiện tại:

- `REGISTERED`: đã được thêm, chưa check-in.
- `WAITING`: đã check-in hoặc được release/resume, sẵn sàng ghép trận.
- `PLAYING`: đang tham gia Match.
- `PAUSED`: tạm ngừng tham gia matchmaking.
- `LEFT`: đã rời Session.

`SessionParticipant UUID` là identity nghiệp vụ. `participantCode`, Buddy Pair và personal access token là các thuộc tính/quan hệ bổ sung, không thay thế identity này.

### Match

State machine:

`CREATED → PLAYING → COMPLETED`

`CREATED | PLAYING → CANCELLED`

Match `CREATED` chưa chiếm Court/Player; việc Start mới chuyển tài nguyên sang `PLAYING`. Complete/Cancel giải phóng trạng thái runtime theo invariant hiện tại.

### MatchPlan

State machine:

`QUEUED → STARTED | CANCELLED`

MatchPlan là kế hoạch/hàng đợi theo Session Court, hỗ trợ tạo, sửa đội hình, di chuyển court, đổi thứ tự, cancel và start. MatchPlan không phải một Match đã chơi. Manual create/update bắt buộc hai thành viên của cùng Buddy Pair phải cùng team nếu cả hai được chọn; chỉ chọn một thành viên vẫn hợp lệ theo semantics hiện tại.

### Buddy Pair

- Là quan hệ giữa đúng hai SessionParticipant trong cùng Session.
- Matchmaking phải chọn đủ cả cặp và xếp họ cùng đội khi cặp còn eligible/được chọn.
- Thay đổi Buddy làm recommendation cũ không còn khớp authoritative evidence và bị từ chối như stale.
- Match/MatchPlan đã tồn tại không bị viết lại hồi tố khi Buddy thay đổi.

### Player / Rating

- Player là identity lâu dài; UUID vẫn là canonical identity, còn `playerCode`
  là mã global immutable do hệ thống sinh để Host hiển thị và tìm kiếm.
- Sports profile hiện có `BADMINTON` và ladder `SkillLevel` 14 mức theo cách gọi thực tế của sân: `NEWBIE`, `WEAK_MINUS`, `WEAK`, `WEAK_PLUS`, `LOWER_INTERMEDIATE_MINUS`, `LOWER_INTERMEDIATE`, `LOWER_INTERMEDIATE_PLUS`, `INTERMEDIATE_MINUS`, `INTERMEDIATE`, `INTERMEDIATE_PLUS`, `UPPER_INTERMEDIATE`, `GOOD_MINUS`, `GOOD`, `GOOD_PLUS`.
- Prior Rating tương ứng: `7, 11, 15, 19, 20, 21, 22, 23, 27, 31, 33, 34, 35, 39`; sáu prior legacy (`WEAK=15`, `WEAK_PLUS=19`, `INTERMEDIATE_MINUS=23`, `INTERMEDIATE=27`, `INTERMEDIATE_PLUS=31`, `GOOD=35`) được giữ nguyên; uncertainty ban đầu là `25/3`.
- Rating hiện tại được persist theo Player/Sport/MatchFormat; rating history được ghi thành event theo kết quả Match.
- Host có thể đổi `SkillLevel` mà giữ nguyên Rating đã học, hoặc chọn recalibrate Rating theo prior của trình mới. Recalibration giữ `ratedMatches`, `rating_events`, `initialSkillLevel` và `weng-lin-pl-v1`, reset uncertainty về prior và ghi audit vào `rating_adjustments`.

## 5. Identity Model

### Player ID

UUID là canonical identity của Player xuyên suốt hệ thống. API mutation,
navigation và persistence relationship tiếp tục dùng UUID.

### playerCode

Mã global, immutable và human-readable của Player, ví dụ `P000123`:

- PostgreSQL lưu số sequence dạng `BIGINT`; API/UI format `P%06d`;
- globally unique, system-generated và không do client cung cấp;
- chỉ dùng cho display/search, không thay thế UUID làm relational/business identity;
- độc lập với `participantCode` cục bộ của từng Session.

### SessionParticipant UUID

Identity nội bộ/nghiệp vụ canonical của một người trong một Session. Được dùng cho:

- check-in và People operations;
- Buddy Pair;
- Match và MatchPlan;
- quan hệ/candidate matchmaking;
- mọi mutation theo participant.

### participantCode

Mã hiển thị dễ đọc, cục bộ trong Session, ví dụ `#3`, `#12`. Chỉ dùng để hiển thị, Host search và phân biệt tên trùng; không bao giờ dùng làm business identity.

### personalAccessToken

Opaque external locator cho Player Session View:

- UUID ngẫu nhiên, được persist;
- immutable và globally unique;
- không phải identity chung của participant;
- dùng để resolve đường dẫn `/player-session/:token` và xác thực lưu đăng ký thông báo cho đúng SessionParticipant.

## 6. Current End-to-End Host Flow

Luồng tạo mới qua UI:

`Home → Create New Session → create/select Venue → create/select Courts → create/select Players → create Session → allocate Courts → add Participants → Start Session → Control Room → Check-In Desk / People Check-In → REGISTERED → WAITING → Buddy / People operations → Runtime Add Court bằng cách chọn existing Court hoặc tạo physical Court rồi allocate → Tạo đề xuất ghép trận hoặc Xếp vào hàng chờ → MatchPlan Queue → Start Match → Complete / Cancel Match → Complete / Cancel Session`

Luồng placement canonical của Host:

```text
WAITING
├─ Tạo đề xuất ghép trận
└─ Xếp vào hàng chờ
        ↓
MatchPlan Queue
        ↓
Court
        ↓
Match
```

Manual Match backend capability và lifecycle của Match đã tồn tại vẫn được giữ
cho recovery, API compatibility và future admin, nhưng tạo Manual Match trực
tiếp không còn là primary Host UI path.

Player trùng `displayName` được phân biệt trước khi cấp phát vào Session bằng
`playerCode · displayName`; mọi lựa chọn/mutation vẫn gửi Player UUID.

Luồng discovery/resume, gồm recovery cho Session chưa bắt đầu:

`Home → discover PLANNED Session → open Session bằng Session UUID → Start → IN_PROGRESS → Control Room`

**A Host can operate a newly created Session end-to-end using UI only.** Normal path không cần Swagger.

## 7. Current End-to-End Player Flow

`Host lấy personal link/QR → /player-session/:token → resolve Session + SessionParticipant UUID → Player Session View chỉ đọc`

Player View hiển thị runtime state `REGISTERED`, `WAITING`, `QUEUED`, `PLAYING`, `PAUSED`, `LEFT`; khi phù hợp còn hiển thị Court, teammate và opponents.

- Player View là read-only đối với trạng thái nghiệp vụ Sports. Qua đường dẫn cá nhân, người chơi có thể chủ động đăng ký nhận thông báo trên trình duyệt có hỗ trợ. Khi backend bật Web Push, trận chuyển sang `PLAYING` và commit thành công sẽ gửi thông báo “Tới lượt bạn!” tới thiết bị đã đăng ký của các thành viên trận.
- Khi người chơi nhấn thông báo, service worker chuyển tiêu điểm tới tab Player View đang mở đúng đường dẫn cá nhân hoặc mở trang đó. Token cũ hoặc không tồn tại dùng màn hình báo không tìm thấy liên kết hiện có.
- Khi tab Player View đang hiển thị và dữ liệu cập nhật cho thấy người chơi vừa chuyển sang một trận `PLAYING` mới, trang hiển thị “Tới lượt bạn!” và tên sân. Thao tác “Bật thông báo tới lượt” chuẩn bị âm thanh và rung cho trang hiện tại nếu trình duyệt hỗ trợ.
- Khi quan sát cùng một MatchPlan của người chơi từ vị trí sau lên vị trí 1, tab đang hiển thị sẽ báo “Sắp tới lượt” cùng tên sân. Cảnh báo này chỉ hiện trong Player View và nhường chỗ cho “Tới lượt bạn!” khi trận bắt đầu.
- PUSH-09 thêm Turn Call bền vững theo Match × SessionParticipant. Player có thể ACK `TÔI ĐÃ THẤY` bằng personal token; ACK chỉ là metadata thông báo và không phải trạng thái nghiệp vụ Sports. Host riêng biệt đánh dấu `Đã tới sân`. Reminder dùng lịch DB T0/5/10/15/20/25, dừng khi ACK/ARRIVED hoặc ở T30; người chưa tới sân hiển thị OVERDUE.
- Player View tiếp tục polling và có nút `Làm mới` để chủ động refetch dữ liệu
  authoritative mà không reload trình duyệt.
- Host thực hiện check-in.
- Player self check-in: **NOT IMPLEMENTED**, không phải current requirement.
- QR auto check-in: **NOT IMPLEMENTED**, không phải current requirement.
- QR chỉ mở personal page, không tạo mutation.

## 8. Feature Status Matrix

| Capability | Backend | Frontend | Overall | Notes |
| --- | --- | --- | --- | --- |
| Create Player | DONE | DONE | DONE | SkillLevel 14 mức; tạo mới phải chọn trình rõ ràng, không mặc định TB |
| Global Player Code V1 | DONE | DONE | DONE | Global display/search code; UUID vẫn canonical |
| Session-local completed Match count visibility | N/A | DONE | DONE | People rows hiển thị count từ authoritative Match collection |
| Player Session View manual refresh | N/A | DONE | DONE | Bổ sung refetch chủ động, giữ polling/read-only |
| Recommendation refresh wording clarification | N/A | DONE | DONE | Recompute dùng “Cập nhật đề xuất”, không hứa phương án khác |
| Create Venue | DONE | DONE | DONE | Có trong Session Setup |
| Create Court | DONE | DONE | DONE | Tạo physical Court trong Setup hoặc Control Room |
| Create Session | DONE | DONE | DONE | Setup UI không cần Swagger |
| Session Discovery / Resume | DONE | DONE | DONE | Home list và mở lại bằng Session UUID |
| PLANNED Session Recovery Start V1 | DONE | DONE | DONE | Start tại Session page bằng API lifecycle hiện có |
| Add Participant | DONE | DONE | DONE | Allocate lúc Setup |
| Add Court | DONE | DONE | DONE | Allocate lúc Setup |
| Start Session | DONE | DONE | DONE | Normal path trong Setup |
| Complete Session | DONE | DONE | DONE | Control Room có confirmation |
| Cancel Session | DONE | DONE | DONE | Control Room có confirmation |
| Runtime Add Participant | DONE | DONE | DONE | Thêm existing eligible Player |
| Runtime Add Court | DONE | DONE | DONE | Chọn existing Court hoặc tạo physical Court rồi allocate |
| Runtime Create Physical Court V1 | DONE | DONE | DONE | Hai API tuần tự, có recovery khi allocation thất bại |
| Check-In | DONE | DONE | DONE | Host desk và People action |
| Buddy Pair | DONE | DONE | DONE | Create/remove, có matchmaking invariant |
| Manual Match | DONE | DONE | DONE | Backend create vẫn tồn tại; Host UI giữ start/cancel/complete recovery cho Match hiện có |
| Matchmaking | DONE | DONE | DONE | Generate, dismiss và queue; accept/start API vẫn tồn tại nhưng không còn là primary Host action |
| MatchPlan Queue | DONE | DONE | DONE | Per-court queue và điều phối plan |
| Host Match Placement Simplification | N/A | DONE | DONE | Hai entry point chính hội tụ vào MatchPlan Queue |
| Manual MatchPlan Buddy Consistency | DONE | DONE | DONE | Server reject split Buddy; editor hiển thị Buddy và chặn submit sai team |
| Deployment Readiness | DONE | DONE | PARTIALLY VERIFIED | Render backend health 200; URL Vercel và Supabase chưa được xác minh độc lập |
| EOP IAM Integration Architecture | NOT IMPLEMENTED | NOT IMPLEMENTED | AUDITED / DESIGNED | Contract, tenancy, role/scope và roadmap tại `docs/IAM_INTEGRATION_ARCHITECTURE.md` |
| Complete/Cancel Match | DONE | DONE | DONE | Manual và recommendation Match |
| Personal Link | DONE | DONE | DONE | Opaque token được cấp theo participant |
| QR | DONE | DONE | DONE | QR mở personal read-only page |
| Player Session View | DONE | DONE | DONE | Hỗ trợ toàn bộ participant runtime states |
| Player Push Subscription Persistence | DONE | DONE | VERIFIED LOCALLY | Tùy chọn qua đường dẫn cá nhân, lưu theo SessionParticipant UUID. |
| Player Turn Web Push | DONE | DONE | VERIFIED LOCALLY | Gửi sau commit. Chrome thực nhận thông báo đúng sân, người chơi đang chờ không nhận. Mặc định tắt trên backend. |
| Player Turn Notification Click | DONE | DONE | VERIFIED LOCALLY | Chrome thực nhận đường dẫn riêng của hai người chơi. Kiểm thử worker xác nhận mở hoặc chuyển tiêu điểm đúng tab. Thao tác nhấn thông báo hệ điều hành cần kiểm thử thủ công. |
| Foreground Player Turn Alert | N/A | DONE | VERIFIED LOCALLY | Cảnh báo một lần theo Match UUID. Tải lại trong lúc đang chơi không phát cảnh báo. Âm thanh và rung thực tế trên thiết bị cần xác minh thủ công. |
| Next Match Alert | N/A | DONE | VERIFIED LOCALLY | Dùng vị trí hàng chờ từ API và chống trùng theo MatchPlan trong trình duyệt. Kiểm tra Chrome với dữ liệu fixture. |
| Turn Call + ACK + Arrival | DONE | DONE | STAGING/BROWSER PASS / PHONE PENDING | DB-backed reminder, token-scoped ACK, Session-scoped ARRIVED và 30-second overdue; staging V10.1 và hosted browser E2E PASS, real-phone reminder smoke chưa hoàn tất. |
| Host Vietnamese UI | N/A | DONE | DONE | Thuật ngữ hiển thị đã được Việt hóa nhất quán; giữ QR theo cách dùng tự nhiên |

## 9. Host UI Capability Checklist

- [x] Start Session
- [x] Complete Session
- [x] Cancel Session
- [x] Runtime Add Participant
- [x] Runtime Add Court
- [x] Runtime Create Physical Court V1
- [x] Setup without Swagger
- [x] Session Discovery / Resume
- [x] PLANNED Session Recovery Start V1
- [x] Vietnam timezone
- [x] Host Check-In Desk
- [x] Personal Link
- [x] QR Personal Link
- [x] Vietnamese terminology polish
- [x] Rating uncertainty explanation / history presentation
- [x] Session → Home navigation
- [x] Global Player Code V1 cho duplicate-name selection
- [x] Session-local completed Match count visibility
- [x] Player Session View manual refresh
- [x] Recommendation refresh wording clarification
- [x] Host Match Placement Simplification
- [x] Manual MatchPlan Buddy Consistency

## 10. Matchmaking Current State

Algorithm hiện tại: `fairness-anchor-buddy-level-session-count-diversity-rating-sum-v6`.

Thứ tự chọn đã xác thực:

1. Chỉ xét candidate hợp lệ và bắt buộc chứa participant chờ lâu nhất (oldest anchor).
2. Buddy Pair phải được chọn đủ và nằm cùng team.
3. Tối thiểu hóa `SkillLevel` spread.
4. Tối ưu vector số Match đã chơi trong Session.
5. Tránh lặp ngay quartet gần nhất.
6. Tối thiểu teammate repeat count.
7. Tối thiểu opponent repeat count.
8. Tối thiểu chênh lệch tổng Rating hai team.
9. Waiting vector tie-break.
10. Player UUID và partition key làm deterministic tie-break.

Recommendation là preview, không tự chiếm resource. Queue/Accept backend tái tạo và so sánh authoritative evidence; thay đổi participant, Court, Buddy, algorithm version hoặc composition khiến evidence cũ bị từ chối như stale. Trong Host UI bình thường, recommendation chỉ được đưa vào MatchPlan Queue; accept-and-start backend vẫn tồn tại cho API compatibility nhưng không còn được expose như primary action.

People rows hiển thị số Match `COMPLETED` trong Session theo
`SessionParticipant UUID`, cùng semantics với fairness reader của backend.
Recommendation là deterministic với cùng authoritative state; UI dùng “Cập
nhật đề xuất” và giải thích kết quả có thể không đổi.

## 11. Rating Current State

- Model: Weng-Lin Plackett-Luce, algorithm `weng-lin-pl-v1`, khóa ở `BADMINTON` + `DOUBLES`; taxonomy 14 mức không đổi rating algorithm version.
- Prior Rating được khởi tạo từ `SkillLevel`; Rating và uncertainty được persist trong `player_ratings`.
- Với persisted Rating, Host có thể chọn `recalibrateRating=true` khi sửa đánh giá trình ban đầu: `rating_value` về prior của level mới, uncertainty về `25/3`, còn `rated_matches` và lịch sử `rating_events` được giữ nguyên; audit được ghi vào `rating_adjustments`.
- Match `COMPLETED` result version 1 là evidence; mỗi lần áp dụng tạo `rating_events`, có idempotency/integrity check.
- Reconciliation tìm completed Match chưa xử lý theo chronology, dùng PostgreSQL advisory lock theo rating context và xử lý atomic.
- Scheduler reconciliation bật mặc định, fixed delay 5 giây; test profile tắt scheduler. Vì vậy cập nhật Rating là asynchronous đối với lifecycle hoàn tất Match.
- Player API trả current Rating và lịch sử Rating; frontend Player Management hiển thị các thông tin này.

## 12. API Capability Map

| Nhóm | API hiện có |
| --- | --- |
| Player | Create, list/search theo name/code, get detail, update SkillLevel với tùy chọn Rating recalibration, read Rating history |
| Venue/Court | Create/list/get Venue; create/list Court theo Venue; get Court |
| Session | Create/list/get; start/complete/cancel; add/list Participants; check-in/pause/resume/leave; add/list/enable/disable Session Courts |
| Buddy/Personal access | Create/remove Buddy Pair; get participant personal access; resolve personal token; register browser push subscription using personal token |
| Match | List theo Session; create manual; start/complete/cancel |
| MatchPlan | Create/list/update/move/reorder/cancel/start |
| Matchmaking | Generate theo Court; accept/start; queue; session-wide preview và queue batch |

`GET /api/sessions` trả collection phẳng, không load Participants/Courts/Matches. Backend sắp xếp `IN_PROGRESS → PLANNED → terminal`, rồi `plannedStartAt DESC`, `id ASC`. Pagination được hoãn cho đến khi volume Session thực tế yêu cầu.

## 13. Frontend Page / Component Map

| Route / khu vực | Trách nhiệm |
| --- | --- |
| `/` | Home; tạo Session mới, xem/mở lại Session hiện có hoặc vào Player Management |
| `/sessions/new` | Full Session Setup: master data, Session, allocations và Start |
| `/sessions/:sessionId` | Host Live Control Room: People, Buddy, Courts, Matches, Matchmaking, Queue, lifecycle |
| `/sessions/:sessionId/check-in` | Host Check-In Desk, tìm kiếm/mã participant và personal link |
| `/player-session/:token` | Resolve opaque token và mở Player View |
| `/sessions/:sessionId/player/:sessionParticipantId` | Player Session View nội bộ, read-only |
| `/players` | Player list/search/create |
| `/players/:playerId` | Player detail, SkillLevel 14 mức, current Rating/history và tùy chọn recalibration |

Các component/hook chính được tổ chức trong `session-setup`, `live-session`, `check-in`, `player-session` và `player-management`; API calls không đặt trực tiếp vào page component.

## 14. Database Migrations

| Version | Nội dung |
| --- | --- |
| V1 | Player / Venue foundation |
| V2 | Session runtime |
| V3 | Match runtime |
| V4 | Rating runtime |
| V5 | MatchPlan Queue |
| V6 | Session Buddy Pair |
| V7 | Session Participant Code |
| V8 | Participant Personal Access Token |
| V9 | Global Player Code |
| V9.1 | Expand Badminton SkillLevel + Rating recalibration audit |
| V10 | Player Push Subscription Persistence in `sports_private.player_push_subscriptions` |
| V10.1 | Turn Call + ACK + ARRIVED runtime in `sports_private.turn_calls` |

**V1–V10.1 IMMUTABLE.** Thứ tự canonical là V1 → V9 → V9.1 → V10 → V10.1. Mọi thay đổi schema tương lai phải dùng migration version mới; không sửa migration đã áp dụng.

## 15. Testing / Verification

- Backend: JUnit/Spring integration tests với Testcontainers PostgreSQL 18.4; có Flyway schema/invariant coverage và pure-domain tests.
- Frontend: Vitest, Testing Library, jsdom; có API contract, model/hook và component interaction coverage; checkpoint còn kiểm tra lint, TypeScript/Vite build và `git diff --check`.
- Focused backend deployment configuration: **3 tests PASS**.
- Full backend deployment-readiness checkpoint: **644 tests PASS**, 0 failures/errors/skips, PostgreSQL 18.4; Maven BUILD SUCCESS.
- Focused frontend API-base configuration: **12 tests PASS**.
- Full frontend deployment-readiness checkpoint: **381 tests PASS**; lint và production build PASS.
- RANK-01 frontend release gate: **383 tests PASS / 42 files**, lint 0 lỗi và TypeScript/Vite production build PASS.
- RANK-01 backend pure/unit release gate trên Java 25: **270 tests PASS**, 0 failures/errors/skips; integration tests tiếp tục dùng PostgreSQL/Testcontainers hoặc hosted staging gate.
- RANK-01 hosted staging gate: PostgreSQL 17.12 trong schema cô lập `rank_v2_test`, Flyway chạy sạch V1 → V9.1 và service health LIVE. Hosted smoke xác nhận `NEWBIE → prior 7` và persisted `TB → TB+` recalibrate `28.765432109 → 31`, uncertainty `→ 8.333333333`, `ratedMatches=1` giữ nguyên và ghi đúng 1 audit adjustment. Smoke runner/config chỉ dùng staging và đã được gỡ trước release.
- Backend multi-stage Docker image build: **PASS** với Java 25 builder/runtime images.

## 16. Current Work

**Current Work: PUSH-09 — local/staging/browser QA PASS; real-phone reminder acceptance pending; production NO-GO**

PUSH-09 đã triển khai Turn Call, ACK, ARRIVED, DB scheduler và migration V10.1. Full backend 684 và frontend 467 tests, lint/build, Render staging V10 → V10.1, Vercel Preview và hosted browser ACK/OVERDUE/ARRIVED E2E đều PASS. Còn phải hoàn tất real-phone T0/T5/ACK reminder UAT. PUSH-08 vẫn chưa được đánh dấu hoàn tất vì click routing và recipient isolation cần bằng chứng riêng.

IAM integration remains paused during this UAT readiness slice. Current product
scope remains `BADMINTON` + `DOUBLES` only.

## 17. Next Recommended Work

1. **Chạy real-phone reminder UAT trên Match staging đã chuẩn bị: T0, T5, ACK dừng.**
2. **Ghi kết quả thiết bị thật vào PUSH-09; chỉ PASS khi receipt và ACK suppression được xác nhận.**
3. **Không merge/rebase main, không xử lý conflict PR #3 và không deploy production trong PUSH-09.**

## 18. Deferred / Not Now

- `SINGLES`.
- Player self check-in.
- QR auto check-in.
- Auth redesign.
- Token rotation, expiry hoặc revocation.
- WebSocket/realtime infrastructure, trừ khi requirement tương lai chứng minh polling hiện tại không đủ.

## 19. Engineering Invariants

- V1 hiện tại chỉ hỗ trợ `BADMINTON` + `DOUBLES`; `SINGLES` được hoãn.
- Backend `Instant`/UTC là thời gian authoritative; frontend trình bày bằng `Asia/Ho_Chi_Minh`.
- Backend business state là authoritative; không optimistic business-state transition.
- Production mutation dùng `retry: false`.
- `SessionParticipant UUID` là identity thật cho business operation.
- Player UUID là canonical identity; `playerCode` chỉ dùng display/search.
- `participantCode` chỉ dùng hiển thị/search, không làm khóa nghiệp vụ.
- `personalAccessToken` chỉ là locator cho Player View, không phải participant identity.
- V1–V10 là immutable; migration PUSH-09 là V10.1 và không được thay bằng V11.
- Live status thuộc `SessionCourt`, không thuộc physical `Court`.
- Buddy Pair không được tách khi pair eligible/được chọn.
- Manual MatchPlan create/update phải xếp hai Buddy được chọn vào cùng team; một Buddy member được chọn riêng vẫn hợp lệ.
- Buddy change không viết lại hồi tố Match/MatchPlan hiện có.
- Recommendation phải được kiểm tra stale với authoritative state trước Accept/Queue.
- QR chỉ mở Player View; không thực hiện check-in mutation.
- Host kiểm soát check-in.

## 20. Obsolete Backlog

Các item sau đã được source/test/UI xác nhận **DONE** và không còn là current backlog:

- Session Start / Complete / Cancel UI.
- Runtime Add Participant / Runtime Add Court.
- Full Session Setup UI không cần Swagger.
- Vietnam timezone handling.
- Buddy Pair backend và Host UI.
- Session Participant Code backend và Host UI.
- Manual Match runtime và frontend lifecycle.
- Matchmaking recommendation, stale protection và Queue; accept/start backend vẫn được giữ.
- MatchPlan Queue và Court Queue UI.
- Host Match Placement Simplification với hai primary entry point hội tụ vào Queue.
- Manual MatchPlan Buddy consistency ở backend và Host queue editor.
- Player Session View.
- Personal random token, Host personal link và QR personal link.
- Host Check-In Desk và Host manual check-in.
- Session Discovery / Resume V1 với deterministic backend ordering.
- PLANNED Session Recovery Start V1 tại Session page.
- Runtime Create Physical Court V1 với partial-failure recovery.
- Global Player Code V1 với duplicate-name-safe selectors.
- Session-local completed Match count visibility.
- Player Session View manual refresh.
- Recommendation refresh wording clarification.

Không chuyển các item này trở lại `Current Work` nếu chưa có regression hoặc requirement mới được source chứng minh.

## 21. Known Gaps / Caveats

- Manual browser acceptance là bước verification, không phải missing feature.
- PUSH-09 thay hàng đợi Turn Call chỉ-in-memory bằng lịch DB bền vững. Một process crash sau khi claim nhưng trước provider send có thể bỏ lỡ riêng một send opportunity; lần due kế tiếp vẫn được DB khôi phục cho tới T30. Match vẫn ở trạng thái đã commit.
- Host Match Placement Simplification đã hoàn tất; tiếp tục manual browser acceptance trước release checkpoint.
- Player self check-in và QR auto check-in không được triển khai và không phải current requirement.
- Render backend đã phản hồi health 200 ngày 2026-09-22. Repository không chứng minh URL Vercel production và health response không xác minh Supabase độc lập; hai phần này vẫn cần kiểm tra trước Host UAT.
- EOP IAM integration vẫn paused và không thuộc Production UAT Readiness slice này; Authentication chưa `DONE`.

## 22. How To Use This Document

Trước mỗi feature mới:

1. Đọc tài liệu này.
2. Audit source liên quan.
3. Xác nhận feature chưa `DONE`.
4. Cập nhật `Current Work`.
5. Implement một coherent slice.
6. Chạy focused verification.
7. Chỉ chạy full checkpoint khi phù hợp.
8. Cập nhật Feature Status.
9. Cập nhật Remaining Gaps / Next Recommended Work.
10. Commit/push feature cùng project-state update khi phù hợp.

## RECONCILE-01 — RANK-01 + PUSH-09 staging reconciliation — 2026-12-01

**Decision: `PASS` for reconciliation/hosted staging verification. Production remains unchanged.**

### Reconciliation and migration

- Feature application reconciliation commit: `e7495222adddd521b6d5d9810909ce07be26c72d`, a normal merge of `main` RANK-01 into the PUSH feature line.
- Canonical migration order is `V1…V9 → V9.1 → V10 → V10.1`. No V11 was introduced and existing migration checksums were not rewritten.
- Clean Render staging PostgreSQL: `dpg-dc73eb2fngtc738fis7g-a` (PostgreSQL 17, Oregon, free staging only).
- Reconciled Render staging deploy: `dep-dc73fhbl550s73ee0md0`, status `live`, running application commit `e7495222adddd521b6d5d9810909ce07be26c72d`.
- Fresh staging startup applied exactly 12 Flyway migrations and finished at `v10.1`, including `V9.1 - expand badminton skill levels and rating recalibration`, `V10 - create player push subscriptions`, and `V10.1 - create turn call runtime`.
- Hibernate/JPA initialized successfully and the Render service reached `server_available`.

### Automated reconciliation evidence

- Backend: **705/705 PASS** after combining RANK-01 and PUSH.
- Frontend: **469/469 PASS** across 47 files.
- Frontend lint: **PASS**.
- Frontend production build: **PASS**.
- Combined browser E2E: **PASS**.
- Disposable production-upgrade simulation: `V9.1 → V10 → V10.1` **PASS**.
- Earlier Android Chrome real-phone PUSH-09 UAT remains authoritative for native notification sound/reminder behavior.

### Hosted external smoke

A repository QA workflow was added at `.github/workflows/reconcile-staging-smoke.yml`. The bounded run:

- workflow run: `46569681354`
- run commit: `27ed2c24d0f467055c292ec05d0e315d199c71f1`
- result: **SUCCESS**
- staging API: `https://sports-session-platform-api-staging.onrender.com`

The smoke verified through the public staging API with disposable data:

- `GET /api/health` → `UP`;
- DB-backed `GET /api/venues` → successful array response;
- explicit `NEWBIE` creation persisted correctly with Rating prior **7** and `ratedMatches=0`;
- Manager recalibration to `GOOD_MINUS` persisted skill, reset Rating prior to **34**, reset uncertainty to `25/3`, and preserved `ratedMatches`;
- four disposable participants reached authoritative `WAITING`;
- matchmaking returned algorithm `fairness-anchor-buddy-level-session-count-diversity-rating-sum-v6` with four eligible players;
- accepting the recommendation created a `PLAYING` Match;
- Match start created exactly four TurnCalls;
- Player A saw only its own TurnCall and ACK changed it to `ACKNOWLEDGED`;
- Host ARRIVED changed Player B to `ARRIVED`; repeating ARRIVED preserved the same `arrivedAt`, proving idempotency;
- Player A token attempting to ACK Player B TurnCall returned HTTP **404**;
- Host authoritative read showed Player A `ACKNOWLEDGED` and Player B `ARRIVED`;
- the disposable Match and Session were cancelled after evidence capture.

The first health request experienced a free-tier cold-start timeout, then bounded retry succeeded; this did not invalidate the smoke.

### Preview and release boundary

- Vercel Preview `dpl_7Tueh7Cn5649QHT5n7X8BBj3GXsB` is `READY` for QA commit `27ed2c24d0f467055c292ec05d0e315d199c71f1`.
- The QA commits after `e749522...` change only release verification workflow/evidence; the Render application deploy remains `e749522...`.
- PR #3 remains draft during release-gate review.
- No PR merge, production deployment, production database mutation, V11, IAM/EOP work, or SINGLES work occurred during RECONCILE-01.

## PUSH-08 WebKit compatibility automation — 2026-12-01

**Automated compatibility result: PASS. Manual physical-device acceptance remains open.**

- Workflow: `.github/workflows/push08-webkit-compat.yml`.
- Passing run: `46571002140`.
- Run commit: `12f00bd35e0d1db00f6fc3820239e6345a265dbd`.
- Engine: Playwright WebKit on Ubuntu GitHub Actions, used as a Safari-like rendering/interaction compatibility check. This is not represented as physical iPhone Safari/Home Screen Web Push evidence.
- Frontend production build completed successfully before browser execution.
- The workflow created a disposable staging BADMINTON DOUBLES Session and real TurnCall through the hosted staging API, then proxied the local production bundle's API requests to that staging service.
- WebKit rendered the personal Player View and active `TỚI LƯỢT BẠN` TurnCall successfully.
- Player View remained read-only; no Host check-in control was exposed.
- `Làm mới` had an accessible button name and remained operable.
- Player turn alert retained `aria-live="polite"` and `aria-atomic="true"`.
- TurnCall section retained `aria-live="polite"` and `aria-labelledby="player-turn-call-heading"`.
- `TÔI ĐÃ THẤY` had an accessible button name, ACK succeeded against staging, the UI reconciled to `Đã xác nhận`, and the ACK button disappeared afterward.
- Disposable Match and Session cleanup completed successfully.
- An earlier run `46570844589` failed before app execution because npm hit an internal dependency-tree error while installing Playwright into the frontend tree. The runner was isolated into `/tmp/pw`; the passing run then completed without changing application dependencies.

This reduces Safari-like DOM/rendering/interaction risk and reinforces the existing live-region regression evidence. It does **not** close the physical-device requirements in PUSH-08. Remaining manual acceptance still includes native notification click behavior, iPhone Safari/Home Screen PWA Web Push where supported, and actual screen-reader spoken output/ordering/deduplication.

## PUSH-08 release decision — Android-first production — 2026-12-01

**Release policy: APPROVED_ANDROID_FIRST.**

The first production release of the PUSH series is approved based on the completed Android Chrome native UAT plus reconciled hosted staging evidence and WebKit/Safari-like compatibility automation.

This decision does **not** remove, disable, or de-scope iPhone support. The existing PWA/Web Push implementation remains unchanged. iPhone Safari/Home Screen PWA notification delivery/click behavior and actual VoiceOver spoken-output verification move to **post-release compatibility validation** rather than blocking the initial production rollout.

Release evidence accepted for the initial production rollout:

- Android Chrome native notification receipt and sound: PASS.
- T≈0/5/10/15/20/25 reminder cadence for non-ACK player: PASS.
- ACK suppression of later reminders: PASS.
- 30-second cutoff and Host-visible OVERDUE: PASS.
- ARRIVED and idempotency: PASS.
- Recipient/token isolation: PASS.
- RECONCILE-01 clean staging migration and hosted RANK/PUSH smoke: PASS.
- Playwright WebKit Player View/rendering/ACK/ARIA compatibility gate: PASS.
- PR mergeability and latest Preview readiness: PASS.

Post-release compatibility backlog, not initial-release blockers:

- physical iPhone Safari/Home Screen PWA Web Push receipt;
- native notification click routing on iPhone;
- actual VoiceOver spoken output, ordering, and deduplication;
- broader iOS device/browser-version matrix.

The production rollout must still be followed by production health, database-backed endpoint, UI, and push smoke checks. If production verification exposes a release regression, stop further rollout work and triage/rollback as appropriate.

