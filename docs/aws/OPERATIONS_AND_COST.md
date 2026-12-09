# SPORTS-AWS — Operations, security, cost & deployment runbook
2026-12-09 | design only | [Index](../09_AWS_MASTER_PLAN.md)

## Account and cost guardrails
Owner UI showed Free Plan with $100 initial credit and expiry 2027-06-09, $10/month budget sports-dev-monthly-budget. Owner reports $200 credit on 2026-12-09 after reward labs; current net balance/individual rewards not independently queried. Known Sydney lab cleanup reclosed PASS_BOUNDED after Owner reports manual snapshots, automated backups and RDS instances all zero; raw follow-up output not supplied. Other observed counts in ledger. Bedrock denied by Free Plan. Sydney ap-southeast-2 profile and regional reads confirmed. New AWS Experience assigns project region (confirm in AWS Settings); Singapore DescribeVpcs explicitly denied by SCP, other reads unverified and alternate-region deployment deferred; no bypass. No advanced activation. Terraform/OIDC/CloudFront/ECS availability unproven. Keep Free Plan; no Paid Plan, Advanced Features, Organizations or recurring charges without explicit Owner decision. Budget alert not hard cap; check whether credits included, monitor gross usage, alert and daily lab inventory. Plan $15–25/month gross target for short lab only, with current $10 alert as early warning; no automatic budget increase. Estimates below not quotes.

| Cost item | Baseline / rule |
|---|---|
| EC2 t3.micro | Console observed Linux $0.0132/h; already reward lab, not full stack |
| EC2 t3.small/medium | verify exact hourly Sydney quote before launch; 2/4 GiB |
| RDS db.t4g.micro | Easy create screenshot PG18 $0.029/h; PG17 quote pending; $21.17/730h compute at that rate |
| EBS / RDS storage | billed while retained; price 20–25 GiB gp3 and backup separately |
| IPv4 | price and inventory separately, release unused IP |
| ECR / S3 | storage/requests/egress; lifecycle, retain last known good images |
| CloudWatch | logs/metrics/traces/alarms/ingestion; 7–14d lab retention, sample traces |
| NAT / ALB / ECS | defer; hourly/data/LCU/compute, include in HA quote |
| KMS / Secrets | use managed keys/basic SSM where available; price secrets/API |
| DNS/CloudFront | check plan, request/egress, domain optional |

Budget scenarios (USD/month gross, tentative not priced for exact region): EC2+Docker lab 7–15; EC2+RDS short lab 15–25; AWS V1 continuous 45–75; ECS+ALB+RDS Single-AZ 75–130; HA 150–300+. Validate via [AWS Pricing Calculator](https://calculator.aws/) and actual console. Illustrative 4h/day *30*0.029 = $3.48 RDS compute, excluding storage, backup, EC2 etc; cannot guarantee 4h/day stopping/starting cadence, billing minima apply. RDS stopped instance can restart after 7 days; storage/backups still bill. Delete disposable DB after reward & test evidence, skip final snapshot only after confirming synthetic-only/no retained evidence required; delete retained automated backups only within lab authorization. No deleting production. EC2 stop vs terminate; verify volume deletion and IP release. DynamoDB table, Lambda URL/function, CloudWatch log groups, IAM lab roles, snapshots, RDS subnet group, unused SG/key pair, ECR images, S3 versions and Terraform-managed resources must be inventoried, delete only verified lab resources with approval. Do not remove default VPC or shared resources. [RDS stop](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_StopInstance.html), [AWS pricing](https://aws.amazon.com/pricing/).

## Environment isolation and secrets
AWS-DEV lab only, separate names/roles/state/DB, synthetic fixtures, no live credentials/domains/player data. Tags Project=sports-session-platform, Environment=dev, Purpose=aws-lab, ManagedBy=terraform/manual; optional Owner/ExpiresAt. MFA enrolled on Owner account; confirm recovery, identity/access model before IAM changes. Retain rds-monitoring-role (standard managed monitoring policy and RDS monitoring service trust observed); review source-account/source-resource trust conditions before reuse. Do not reuse broad PowerUserAccess as runtime policy; Owner reports both lab PowerUser roles removed. Use short-lived federation/OIDC, scope trust to repo/environment/branch and approval, exact permission boundaries. Parameter Store SecureString or Secrets Manager if supported, no plaintext secrets in Git/CI/logs/TF state, encrypt state, control state access/lock. No personal access tokens in browser URLs or logs, redact query strings. Separate roles migration/runtime, restricted DB SG, verify TLS CA, no public port 5432/8080/actuator. Restrict frontend and direct API access to authorized testers; app authentication/tenant boundaries not certified by cloud IAM. PWA Web Push test sink or disabled by default.

## Operator tooling checkpoint (2026-12-09)
Owner terminal confirms AWS CLI 2.43.5 and Terraform 1.17.3 on macOS Intel, STS identity succeeds with sports-dev profile. Prefer official verified binary over Homebrew for Terraform on this host; Homebrew blocked by Xcode/CLT and Intel support. Preserve Java/Docker/Node tooling for other workstreams; do not perform broad upgrades. Interactive login credentials are preferred; no long-lived root keys. OrbStack Docker server 27.4.1 and Compose 2.32.4 confirmed; STS principal type assumed role. Provider compatibility with login credentials and actual identity permissions remain unverified. Use explicit profile/region for read-only inventory, count successful results only, record access errors separately. No Terraform apply/destroy or new resources in Foundation. Next local provider smoke uses a separate CLI credential_process profile referencing sports-dev, provider 6.43.0 pinned for the smoke only, data sources only, init/validate/plan. Do not print exported credentials or commit local provider caches/plans/state.

## IaC & CI/CD future layout (proposed, not created)
`infra/aws/modules/{network,compute,rds,frontend,observability,identity}`, `infra/aws/environments/dev`, later staging/prod independent state; pin Terraform/provider versions and lockfile. Do not modify existing workflows until separately approved. First local plan/dry-run, show resource cost and diff, manual apply approval, no automatic destroy. GitHub Actions -> exact-head tests -> build image and immutable digest -> ECR -> approved DEV deployment -> health/readiness -> smoke and QA. For frontend npm ci, build, publish hashed assets first, retain old assets, update entry/manifest safely, CDN invalidation narrowly. Runtime env via SSM/role; no production provider secrets. On EC2 use Docker restart policy and health checks, explicit service lifecycle, no privileged container. Enforce active-session release gate separately, no forced session closure. Record application commit, image digest, provider resource identity, IaC plan hash, config version, prior known-good digest and rollback test. No automatic DB down migration; schema compatibility and forward fix/recovery separate. Terraform remote state optional after approved access/price. Docs-only commits use [skip render], frontend unaffected; no manual deploy.

## Monitoring and alert design
Existing Spring Actuator/Micrometer and app observability are starting point. CloudWatch Agent or equivalent for EC2 RAM/filesystem (basic EC2 does not provide them by default); structured app logs with correlation ID, latency, normalized route/status, no tokens/PII; trace sampling + OTel only after cost/coverage review; do not expose metrics. RDS standard Database Insights, pg_stat_statements and slow query diagnosis where available; no expensive advanced mode by default. SNS email confirmation and synthetic test.
| Metric | Proposed alert |
|---|---|
| health/readiness | repeated failure -> incident; restart only safe |
| API p95 / HTTP5xx | >500ms generic exploratory or endpoint SLO breach; >1% with adequate sample |
| CPU/RAM/EBS | sustained CPU >80%, RAM >85%, disk >80%; track CPU credits |
| DB | free storage/memory, connections, pool pending, lock/slow queries |
| SSE/Notification | disconnect spike, backlog/overdue, duplicate/failure |
| Finance/Rating | confirmed invariant mismatch critical, no auto mutation |
| backup/restore | failure/age and measured RPO/RTO |

For every alert record owner, severity, window/sample floor, dashboard, action and test evidence; tune to avoid false alarms. Alarm state OK is not proof of successful delivery. No automatic scaling until evidence.

## Recovery and cutover
Backup RDS automatic retention chosen by lab goal, test isolated restore and normalized schema/constraints/checksums, verify app read/write synthetic and measure RPO/RTO; delete test snapshots after evidence. Production RPO/RTO/SLA unspecified, do not invent guarantees. EC2 restore previous immutable image/config only after schema compatibility. ECS rolling circuit breaker rollback to prior completed deployment, test failure and readiness/drain first. Multi-AZ/failover distinct from backup. Production cutover separate PM/Owner approval with provider snapshot, dependency/export plan, secure transfer, reconciliation, active-session fence/drain, rollback window, user comms and fresh test. No data copying or production migration authorized in current AWS doc workstream.
