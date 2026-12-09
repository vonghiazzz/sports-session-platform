# SPORTS-AWS — Architecture V1 / V2
2026-12-09 | design approved in direction only, implementation pending
[Index](../09_AWS_MASTER_PLAN.md)

## ADR-001 — keep modular monolith
Use current Spring Boot application boundary; modules Player, Session, Court, Match, Rating, Finance, Notification and Audit remain in one deployable unit. No microservice split, Kubernetes, new schema, EOP/IAM integration or business-rule change merely to move cloud. Preserve existing APIs, authorization/capability boundaries, 4/4 ACK policy where applicable, finance reconciliation, rating correctness, and player without skill behavior. Actual current baseline semantics outrank planned features; do not assume PR #107 or tenant foundation deployed.

## V1 topology
```mermaid
flowchart TD
  U[Owner / Host / Player PWA] --> CF[CloudFront HTTPS]
  CF -->|static assets| S3[Private S3 origin OAC]
  CF -->|API / SSE no cache| N[Nginx HTTPS origin]
  N --> B[EC2 Docker Spring Boot Java 25]
  B -->|JDBC TLS 5432| DB[(RDS PostgreSQL 17 private)]
  CI[GitHub Actions OIDC] --> ECR[ECR immutable digest]
  ECR --> B
  SSM[SSM / IAM role] --> B
  B --> CW[CloudWatch logs metrics traces]
  DB --> CW
  CW --> SNS[SNS alerts]
```
CloudFront is optional until origin TLS and SSE are verified; initial private lab may use SSM port forwarding or SSH tunnel, no public app. If a public test hostname is needed, enforce access control on both frontend and API (not CORS or secret URL), HTTPS and authorized test users. No publicly exposed DB or management/metrics port. Use CloudFront VPC origin only if eligible and SSE compatibility verified, otherwise restricted TLS public origin with origin access verification; do not assume CloudFront static CDN automatically handles SSE. Dedicated API hostname is fallback if stream fails. Cache immutable hashed assets, short/no cache HTML and manifests/service-worker; API and SSE disable cache, forward needed query/headers/cookies, verify no buffer/compression-induced delay, heartbeat/reconnect and origin timeout. OAC and S3 Block Public Access. Route 53/domain optional; do not purchase without approval.

### Networking
See [network module design and gates](NETWORK_DESIGN.md). Custom dev VPC at implementation (default VPC acceptable only for reward lab), two AZ subnets for RDS subnet group, DB private/no public access. Single-AZ RDS for lab. EC2 public subnet only if needed; SG allows admin My IP /32 if SSH, preferably SSM when available; restrict HTTPS origin ingress and authenticate. DB SG allows TCP5432 solely from app SG. No NAT Gateway, ALB, extra endpoints or Elastic IP by default in cost-minimal lab; if private workloads need outbound, price alternatives and seek approval. DNS, egress and TLS paths must be tested; SSM requires network reachability. IAM roles for EC2 and CI, no long-lived keys. Free Plan availability may block services and roles; do not upgrade automatically.

### Sizing and runtime
Prefer x86 EC2 t3.small 2 vCPU/2 GiB for separated RDS only after JVM/headroom tests. t3.medium 4 GiB is catalog-available but HOLD on Free Plan (not on published eligible list); do not upgrade if headroom fails. Evaluate eligible 4+ GiB alternative separately or reduce test scope. No all-in-one deployment authorized. 20–25 GiB encrypted gp3 with cleanup policy; use existing Dockerfile, image digest pinned, run non-root spring user; build on CI/Mac, not small EC2. ARM64 only after verifying base images/native deps and exact build. RDS db.t4g.micro 2 vCPU/1 GiB, 20 GiB gp3 as lab starting point; not proven capacity. PostgreSQL 17.12 proposed highest minor observed in Sydney catalog, runtime compatibility pending. Separate migration principal (DDL) and runtime principal (minimum DML/sequence privileges); require TLS verify-full and CA trust, schema ownership checks, no app superuser. Existing startup Flyway enabled by default; prove separate migration execution and disable runtime migration only after explicit compatible configuration/QA, never bypass validation. No auto migration of production. Hikari pool start small based on actual DB max connections, record pool wait and memory, do not copy isolated Hikari20 tuning blindly. For disposable capacity reference: backend cap 2 CPU/2 GiB, DB 1 CPU/1 GiB, load generator separate. Set explicit limits after measuring JVM heap/native memory and RDS connections, OOM and CPU credits.

### Application/real-time boundaries
One backend instance until cross-instance fanout proof. SSE streams no buffering and appropriate idle timeouts; client reconnect must resync authoritative state, dedupe events, avoid stale GETs and duplicate refetch. Preserve existing NOTIFY-04 approved semantics and distinguish deferred code from live. For async jobs only when demonstrated need, durable outbox/queue, idempotency keys and retry/DLQ with test sink. Do not enable real Web Push in synthetic tests. No Redis by default. Application errors structured with request/correlation ID; no secrets, raw tokens, PII. Actuator health is internal/read-only, metrics protected.
Existing Release Gate policy governs drain/admission fence/active sessions, not implied by EC2/ECS; no production changes without exact runtime proof.

## V2 — conditional Enterprise target
```mermaid
flowchart TD
 U[Clients] --> CF[CloudFront / optional WAF]
 CF --> S3[Private S3]
 CF --> ALB[ALB HTTPS]
 ALB --> T1[ECS Fargate task AZ A]
 ALB --> T2[ECS Fargate task AZ B]
 T1 --> DB[(RDS primary)]
 T2 --> DB
 DB -. replication/failover .-> ST[(RDS standby)]
 T1 <--> BUS[Shared event distribution / durable outbox]
 T2 <--> BUS
 BUS --> Q[SQS jobs / DLQ if required]
```
ECS single-task trial first; only scale to 2+ after prove event fanout, scheduler lease/idempotency, finance/rating concurrency, reconnect, worker drain, migration coordination, failure/recovery. ALB idle timeout/heartbeat, health/readiness, deployment circuit breaker/rollback to prior completed deployment. Multi-AZ RDS is availability not a read scaling substitute; validate failover and restore. WAF/security tooling conditional. Price NAT/private endpoint topology explicitly; don't present enterprise HA as cheap. EKS/microservices only upon justified independent scaling/ownership requirements. No automatic production scale or cutover.

## ADRs
- 001 modular monolith; 002 PG17 initial compatibility, PG18 upgrade separate; 003 managed DB private / Single-AZ lab; 004 container immutable artifacts; 005 observability before scaling; 006 cost-first no always-on premium components; 007 isolation and evidence first; 008 ECS HA gated. See decision log.
References: [RDS extension matrix](https://docs.aws.amazon.com/AmazonRDS/latest/PostgreSQLReleaseNotes/postgresql-extensions.html), [ECS circuit breaker](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-circuit-breaker.html).
