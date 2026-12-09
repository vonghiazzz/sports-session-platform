# SPORTS-AWS — Decision and evidence ledger
[Index](../09_AWS_MASTER_PLAN.md) | Append-only, 2026-12-09

## Decisions (Owner-approved direction, not runtime authorization)
| ID | Decision | Rationale / tradeoff | Status |
|---|---|---|---|
| AWS-ADR-001 | Modular monolith Java25/Spring Boot | maintain existing business transactions, avoid microservice overhead | ACCEPTED_DIRECTION |
| AWS-ADR-002 | PG17.x supported patch first | Owner reports Supabase 17.6; avoid simultaneous provider/major change; PG18 separate lab | ACCEPTED_DIRECTION |
| AWS-ADR-003 | EC2 Docker + RDS private Single-AZ + S3/CloudFront | predictable runtime, managed DB, CDN; single points of failure accepted for dev | ACCEPTED_DIRECTION |
| AWS-ADR-004 | ECR + immutable digest + GitHub OIDC + Terraform | reproducibility and least privilege; Free Plan eligibility pending | ACCEPTED_DIRECTION |
| AWS-ADR-005 | CloudWatch/Micrometer/OTel, SNS | correlate failures and performance; cost/availability gates | ACCEPTED_DIRECTION |
| AWS-ADR-006 | cost-first on-demand, no upgrade | budget $10 alert, target $15–25 gross lab only; actual pricing pending | ACCEPTED_DIRECTION |
| AWS-ADR-007 | isolated synthetic AWS-DEV, production unchanged | no risk to active users or existing releases | ACCEPTED_DIRECTION |
| AWS-ADR-008 | ECS Fargate+ALB+RDS Multi-AZ later | scale only after distributed SSE/worker/finance/DR proof | HOLD |
| AWS-ADR-009 | Sydney lab, compare Singapore only when permitted | region observed, actual RTT and service eligibility unmeasured | PROPOSED |

All decisions: date 2026-12-09, Owner chat approval of architecture direction; PM authored details as proposed defaults. No production cutover, code/schema edits, provider upgrade, new paid services or ECS scaling authorized. Rollback of documentation by revert docs commit; runtime rollback gate required separately. Costs in operations doc. Current application baseline 24e8bfe17e93bd4d3028008fa8205afde3d39d7c; tree 553ce29f988b8dd552b80fc331fbfe36255f25e1.

## Evidence checkpoint (Owner screenshots/Terminal; source review)
| Item | Observed | Disposition |
|---|---|---|
| AWS Free Plan | $100 initial, expiry Jun 9 2027 | historical Owner UI; current balance pending |
| MFA | WebAuthn enrolled | PASS_BOUNDED; recovery/login not independently tested |
| Budget | sports-dev-monthly-budget $10, OK | PASS_BOUNDED; gross-credit alert check pending |
| Bedrock | upgrade required prompt | BLOCKED on current Free Plan; no upgrade |
| DynamoDB | sports-lab-player-events Active; P001 Query 1 item/0.5 RCU | PASS_BOUNDED; reward & cleanup pending |
| Lambda | sports-lab-web-function created, console test succeeded | PASS_BOUNDED; HTTP invocation, reward, auth and cleanup pending |
| EC2 | sports-credit-lab running 3/3; SSH/Linux 2 vCPU, 913 MiB usable, 8GiB; shutting-down screenshot then Owner reports terminated | PASS_BOUNDED; actual terminated/volume/IP cleanup and reward pending |
| RDS | Easy create showed 18.3, db.t4g.micro 20GiB $0.029/h; encryption enabled, private, Single-AZ | creation NOT_VERIFIED; switch to PG17.x if not created |
| Supabase | Owner reports server_version 17.6; screenshot 20 total, 20 success, 0 failed | PASS_BOUNDED row counts; exact head/checksum/dependencies pending |
| Extension list | pg_stat_statements, pgcrypto, plpgsql, supabase_vault, uuid-ossp | inventory observed; dependency portability pending |
| GitHub | exact main/tree + pom/Dockerfile/package-lock/application.yml/migrations/compose | SOURCE_REVIEW_PASS; no runtime tests |
| Credit reward | actual total not provided | PENDING; do not count forecast as received |
| AWS deployment | none verified | NOT_STARTED |

Related PM evidence: [#108 performance authorization](https://github.com/vonghiazzz/sports-session-platform/issues/108#issuecomment-7512229257), [#102 priorities](https://github.com/vonghiazzz/sports-session-platform/issues/102#issuecomment-7512566785). Preserve all restrictions and accepted scope. No new competing runner or repeated audit.

## Next entry template
Date/time (ICT/UTC); AWS decision/work item ID; exact app SHA/tree and docs commit; before/after configuration; reason and alternatives; scope/exclusions; cost delta/quote and expiry; risk/dependency and rollback; evidence URLs/hashes, test counts/limitations; owner/team; PM/Owner approval reference; status; next action. Never include credentials, account identifiers, public IPs, real player data or raw tokens in this ledger. Update index and impacted document in same PR; preserve old decisions with explicit SUPERSEDED pointer.

## 2026-12-09 ICT — AWS-CLEANUP-01 closeout (bounded)
Prior checkpoint: fac5c0c084c4c8a962431d4d35f97055db1ff113. Application baseline unchanged from index (not revalidated as latest main in this closeout).
- Owner screenshots: Sydney EC2 instances, EBS volumes, owned snapshots, Elastic IPs, DynamoDB tables and RDS databases empty; Lambda returned to introductory page (not explicit list API proof); CloudWatch overview showed no alarms. IAM list no longer showed PowerUserRole.
- Owner confirmations: lab security group and key pair removed, Lambda log group removed, PowerUser-lambda-1 removed, RDSOSMetrics removed, RDS/DynamoDB backups removed; AWS credit $200 (balance reported, not independently queried). Cost Explorer Dec 1–9 daily by service displayed $0.00 with one applied filter; provisional and subject to billing lag.
- Retain rds-monitoring-role: screenshots show one AWS-managed AmazonRDSEnhancedMonitoringRole policy, trust monitoring.rds.amazonaws.com / sts:AssumeRole, no permission boundary, CloudWatch Logs as one allowed service and last accessed Today. Trust not scoped with source conditions in shown JSON; review hardening before reuse. Retain system roles/default VPC/MFA/budget; no additional deletion authorized.
- Disposition: AWS-CLEANUP-01 PASS_BOUNDED, AWS-01 PASS_BOUNDED; supersedes earlier pending reward/cleanup status for known lab resources only. Exact per-activity rewards, all-region inventory, current gross usage and exact RDS engine runtime not independently verified. No compatibility PASS inferred.
- Next: AWS-FOUNDATION-01 read-only identity, CLI and inventory, cost reconciliation; no new infrastructure or spend. No source/schema/production changes. Docs rollback by revert of closeout commit.

## 2026-12-09 ICT — AWS-FOUNDATION-01 operator tooling checkpoint
Prior checkpoint: 54f791650ce3896b16333823d68a10ad6d740a78. Owner terminal: macOS 26.7.1 x86_64, Homebrew 7.0.19, Git 2.39.2, gh 2.86.0, Docker client 27.4.1, Corretto Java 25.0.3, Node 24.12.0/npm 11.6.2. AWS CLI installed at /usr/local/bin/aws, version 2.43.5. Homebrew Terraform install blocked by outdated Xcode 14.3.1/CLT and Intel Tier 3 support; avoid broad upgrades/removing toolchains. Official darwin_amd64 binary installation path recommended; Owner terminal confirms Terraform 1.17.3 on darwin_amd64 (checksum output not supplied). Owner terminal confirms AWS_AUTH=PASS for aws sts get-caller-identity --profile sports-dev after interactive login flow; no credentials or IDs recorded. AWS agent skills/MCP setup was advised deferred, not independently verified. No root access keys requested. CLI and Terraform executable/authentication gates PASS_BOUNDED; Terraform provider auth, actual IAM principal/least privilege, region config, Docker daemon, current inventory and billing remain pending. No provisioning, apply/destroy, source/schema changes or production deployment authorized. Next run bounded read-only inventory and local tool verification; record errors as unverified, never zero. Application baseline unchanged from index, not revalidated in this docs checkpoint.

## 2026-12-09 ICT — Foundation read-only inventory and backup correction
Prior docs checkpoint: 119341717add691fd6f3105d1206ac6fba6e01bf. Owner CLI output: OrbStack context, Docker client/server 27.4.1, Linux AMD64, Compose 2.32.4, 16 logical CPUs, Docker memory 16828637184 bytes (~15.67 GiB), Mac memory 32 GiB, disk available 563 GiB. Docker engine gate PASS_BOUNDED; no container build/runtime load test. sports-dev profile ap-southeast-2 and STS ASSUMED_ROLE, auth PASS; effective policy scope unknown.
- Sydney 18 regional checks: 15 zero, 1 manual RDS snapshot, 1 automated DB backup record (query not status-filtered), 1 VPC. Global S3 buckets 0, IAM roles 14. No account-wide zero claim. Prior RDS backup removal confirmation superseded by current CLI counts; AWS-CLEANUP-01 / AWS-01 REOPENED_RDS_BACKUPS only. Verify exact DB origin and status, delete only confirmed disposable lab backups, then recheck. No deletion performed by PM. [AWS retained backup costs and behavior](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_WorkingWithAutomatedBackups.Retaining.html).
- Singapore 18/18 UNVERIFIED, not zero; stderr suppressed so exact reason unknown. [AWS project region documentation](https://docs.aws.amazon.com/accounts/latest/reference/project-regions.html) confirms New AWS Experience assigns one region for regional resources; check AWS Settings > Project > Overview > Additional Info. ADR-009 updated direction: Sydney for current DEV planning, Singapore deferred unless future separately approved account/region capability change; no advanced activation or paid upgrade. Latency and pricing not measured. No production region decision.
- Foundation remains PARTIAL_PASS; outstanding: RDS backup disposition, default VPC identity, project region confirmation, IAM scope, Terraform provider authentication, billing reconciliation, MFA recovery. No source/schema changes, provisioning, or production deployment. Application baseline not revalidated. Docs rollback via revert.

## 2026-12-09 ICT — RDS residual identity and regional denial verified
Prior docs checkpoint: 083e6269a4f8b00b799ef360095117b55e1dc058. Owner CLI confirms sports-lab-postgres-snapshot (available, manual) and retained automated backup from sports-lab-postgres, PostgreSQL 18.3, configured storage 20 GiB each (not measured billed backup size). Default VPC true, available, CIDR 172.31.0.0/16; retain. Lab database existence historically confirmed by backup metadata; no app compatibility result. Exact IDs omitted from ledger. Deletion pending Owner execution and zero-count evidence; no deletion performed by PM. Singapore EC2 DescribeVpcs returns UnauthorizedOperation with explicit SCP deny for AccountFullAccessRole session; prior regional unverified status remains, no bypass/role escalation/advanced upgrade. Sydney is current DEV working region; confirm assigned project region in AWS Settings before provisioning. Effective IAM least privilege still unverified. No source/schema, infrastructure or production change.

## 2026-12-09 ICT — RDS cleanup reclose and read-only IaC gate
Prior docs checkpoint: b51df5b63b49bc42443e4cd7e673bc2618fba82f. Owner reports manual snapshots, automated backups and RDS instances all zero after targeted lab cleanup. Raw zero-count terminal output not supplied; accepted as Owner confirmation, PASS_BOUNDED for known Sydney lab. Supersedes REOPENED_RDS_BACKUPS. No independent live API access, no account-wide/billing claim. Retain default VPC and 14 previously observed IAM roles; Singapore SCP denial remains. Next AWS-IAC-01: proposed isolated local read-only smoke, Terraform 1.17.3, provider 6.43.0 exact for reproducible smoke (not latest or final production pin), separate CLI credential_process profile using existing sports-dev temporary login, no credential output, data sources only, init/validate/plan, zero managed changes. Provider auth and AZ/VPC outputs not yet verified. No apply/destroy, new cloud resources, permission changes or production modifications. [AWS CLI process credentials](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html). Application baseline not revalidated. Docs rollback via revert.

## 2026-12-09 ICT — AWS-IAC-01 read-only provider smoke PASS
Prior docs checkpoint: 8e681d8880a9e12cc469de5f6c37faaae6675aaf. Owner terminal reports TERRAFORM_PROFILE_AUTH=PASS using sports-terraform-smoke credential_process bridge; Terraform 1.17.3 / hashicorp/aws 6.43.0 installed (signed by HashiCorp per init), lock file created, validate successful, plan successful. All three data sources read successfully in ap-southeast-2; available AZ names 2a/2b/2c, count 3, VPC count 1, default VPC count 1. Plan output changes only, no managed resource changes, no apply reported. PASS_BOUNDED for local provider/auth/read-only smoke; no creation permissions, runtime compatibility, multi-AZ readiness or production release inferred. Local path and credentials omitted. Provider version pinned for smoke, not final production selection. Next read-only IAM policy inventory and RDS PG17/EC2 catalog availability; actual Free Plan eligibility, gross billing, MFA recovery, IAM least privilege, architecture design and cost approval remain open. No production, source, migration or provisioning changes. Docs rollback via revert.
