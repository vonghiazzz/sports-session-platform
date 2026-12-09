# SPORTS-AWS — Master Plan and status
Updated 2026-12-09 (ICT) | Owner-approved architecture direction | DOCUMENTATION ONLY / CREDIT LAB CLEANUP ACCEPTED (BOUNDED) / FOUNDATION IN PROGRESS / PRODUCTION NO-GO

This is the authoritative AWS workstream index, not a replacement for [Sports Master Plan](01_MASTER_PLAN.md). No authority to change production, main application, migrations, EOP/E4A or performance implementation. Owner approved the design in chat on 2026-12-09. Provisioning, runtime work, spend above the stated lab envelope and production release require separate gates.

## Canonical documents
- [Architecture and ADRs](aws/ARCHITECTURE.md)
- [Compatibility and acceptance](aws/COMPATIBILITY_AND_QA.md)
- [Operations, security and FinOps](aws/OPERATIONS_AND_COST.md)
- [Decision and evidence log](aws/DECISIONS_AND_EVIDENCE.md)

## Frozen application reference
Main observed 2026-12-09: `24e8bfe17e93bd4d3028008fa8205afde3d39d7c`, tree `553ce29f988b8dd552b80fc331fbfe36255f25e1`. Read-only source review; verify exact SHA again before implementation. Docs branch HEAD is not the application baseline.
Current architecture declared in README: React/Vite on Vercel, Spring Boot Java 25 on Render, PostgreSQL on Supabase. Owner SQL screenshot reports server_version 17.6, 20 successful Flyway history rows and zero failed. Highest applied version/checksums not captured in latest screenshot; repository has V18 and 20 migration files. Do not confuse schema V18 with PostgreSQL 18.
Target AWS V1: modular monolith, single EC2 Docker runtime, RDS PostgreSQL 17.x patched minor, private DB, S3/CloudFront, ECR, CloudWatch, IAM/SSM, Terraform and GitHub Actions OIDC. ECS Fargate + ALB + RDS Multi-AZ is a later conditional target. Start with on-demand isolated labs. Sydney ap-southeast-2 is observed in Owner console; benchmark Singapore if account and budget permit. Do not change region/plan blindly.

## Roadmap and exit gates
| ID | Work | Owner/team | Exit evidence | Status |
|---|---|---|---|---|
| AWS-00 | Free Plan, identity/MFA, $10 alert budget, operator tooling | Owner/A | CLI 2.43.5, Terraform 1.17.3, STS auth PASS (Owner output); Docker server, identity scope, region/inventory, billing pending | FOUNDATION_PARTIAL_PASS |
| AWS-01 | Credit labs DynamoDB/Lambda/EC2/RDS | Owner | Owner reports $200 credit; known Sydney lab cleanup accepted; read-only inventory and billing follow-up | PASS_BOUNDED |
| AWS-02 | Exact stack and provider compatibility | B/F/D | PG17 minor, extensions/dependencies, roles, Flyway validate, exact SHA | SOURCE_REVIEW_PARTIAL |
| AWS-03 | Network/identity/cost design + approved IaC plan | A | topology, terraform plan, cost estimate, no prod targets | PENDING |
| AWS-04 | Isolated EC2/RDS smoke, separate synthetic data | A/F/G | image digest, health, private TLS DB, 20 migrations, no production credentials | PENDING |
| AWS-05 | Frontend delivery and browser flows | H/C/G | HTTPS, PWA, deep links, SSE and reconnect, cache/version safety | PENDING |
| AWS-06 | Observability | A/F/C/G | metrics/logs/traces, synthetic alert delivery, redaction | PENDING |
| AWS-07 | Performance comparison | F/H/C/G/B/D | reuse approved #108 evidence, controlled fixture and latency breakdown | BLOCKED_ON_SCOPE_AND_BASELINE |
| AWS-08 | CI/CD and repeatable infrastructure | A/G | OIDC least privilege, reproducible plan/apply/destroy, exact image, manual approvals, rollback | PENDING |
| AWS-09 | Backup/restore and security | D/B/E/G | isolated restore + schema/signatures, roles and finance invariants | PENDING |
| AWS-10 | AWS DEV/UAT acceptance | G/Owner/PM | business/browser/physical-device tests, cost, cleanup, known gaps | PENDING |
| AWS-11 | ECS single-task trial then multi-instance | A/C/F/B/D/G | multi-instance fanout, idempotency, drain, deployment rollback | HOLD |
| AWS-12 | Enterprise HA / production migration | PM/Owner | SLA/RPO/RTO, failover, financial approval, cutover plan, fresh production GO | NO_GO |

No schedule commitment; sequence is gate-driven. G coordinates the single heavy Mac executor; EOP E2/E3 priority and existing E4A execution rules are unchanged. Use idle slots only when approved. Do not rerun accepted F02 or security/DR gates without cause. AWS labs cannot satisfy #108 baseline automatically or authorize Phase 1. See [#108 PM scope](https://github.com/vonghiazzz/sports-session-platform/issues/108#issuecomment-7512229257) and [#102 priorities](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7512566785).

## Immediate next action
AWS-CLEANUP-01 accepted within identified lab scope on 2026-12-09 ICT, based on Owner screenshots and confirmations, not a live account-wide audit. Owner reports $200 credit; keep Free Plan and $10 budget. No need to repeat reward labs or create RDS now.
Continue AWS-FOUNDATION-01 under AWS-00: Owner terminal confirms AWS CLI 2.43.5 x86_64, Terraform 1.17.3 darwin_amd64 and successful STS get-caller-identity for sports-dev after interactive login flow. Do not reinstall tools. Next verify profile region, principal type (redacted), Docker daemon/Compose and read-only inventory across previously used regions; compare Sydney/Singapore availability without provisioning. Confirm MFA recovery and budget alert/gross usage. Terraform provider authentication has not yet been tested. Do not share credentials or account identifiers. Check current billing after reporting delay and review any remaining resources; do not delete unknown/shared resources. Retain standard rds-monitoring-role; review scoped trust before reuse. No paid upgrade, long-lived root access keys, Terraform apply, EC2/RDS provisioning or production changes. Next AWS-02/03 compatibility, region/cost and IaC review remain gated. No AWS application deployment yet.

## Change control
For every change record date, decision ID, exact before/after baseline, scope, rationale, dependencies, risk, cost delta, rollback, evidence link, owner, approval and status in [decision log](aws/DECISIONS_AND_EVIDENCE.md). Update this index and affected canonical doc in the same docs PR. Technical/runtime evidence outranks plans. No fabricated PASS; use PROPOSED, PENDING, BLOCKED, PASS_BOUNDED, FAIL, ACCEPTED, SUPERSEDED. Keep history append-only. No secrets or player PII in GitHub. Docs only: use [skip render] and affected-project skipping; do not manually deploy, and verify provider trigger results before merging.
