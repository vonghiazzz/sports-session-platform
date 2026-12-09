# SPORTS-AWS — Runtime batch plan
2026-12-09 ICT | AWS_RUNTIME_BATCH_PLAN_READY

Owner requests larger execution batches. Preserve 19 network + 3 identity resources, QA 23/23 and both local state backups. Candidate 8669c34fec61f76ce6c1f9d108449023659f41fb (five new files under dev-runtime); separate local Terraform root/state. No apply until consolidated review and explicit Owner approval.

## Plan scope
- EC2 t3.small AL2023 x86_64 (resolve and pin AMI ID from public SSM parameter); public subnet 2a, explicit billable public IPv4 for outbound SSM, existing app SG no ingress, encrypted gp3 20 GiB, IMDSv2 required hop 1, standard CPU credits, no SSH/key/user data.
- RDS PostgreSQL 17.12 db.t4g.micro, private 2a, existing DB SG/subnet group, default postgres17 force_ssl=1 preflight, encrypted gp3 20 GiB, Single-AZ, no autoscaling, backup 1 day, RDS managed master secret, no password in configuration. Deletion protection on; later separate approval to disable and destroy synthetic lab, skip final snapshot only after explicit confirmation. No master credentials to app/SSM role.
- ECR sports-dev-backend immutable tags, AES256, scan on push; verify registry scan mode and cost. No image push yet.
- New inline ECR pull policy on existing role: GetAuthorizationToken Resource *, 3 pull actions scoped to ECR repository ARN. Deliberate extension of previously no-inline role baseline only if approved. Prior state byte unchanged does not prove actual IAM unchanged. Rebaseline exact IAM QA post-apply; no other grants.

## Gates
Owner batch output B01–B15 completed; prior states unchanged; dependency binding was local state outputs, not independent live verification; AMI/catalog and runtime inventory read PASS; ECR BASIC and Secrets Manager list PASS; 20 migration files scanned (three gen_random_uuid references), not compatibility certification; actual fmt/init/validate and exact 4/0/0 plan PASS. Plan and lock hashes in ledger. ECR policy JSON deferred until ARN known; source scope reviewed and live QA required. No apply. Owner confirms actual Sydney gross pricing incl public IPv4, storage, Secrets Manager, scan/transfer/backup, Free Plan eligibility, explicit lab time/cleanup plan. AWS-managed secret charges: https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-secrets-manager.html ; RDS stop costs https://aws.amazon.com/rds/postgresql/pricing/ . No automatic paid upgrade. Actual permissions only proven by execution; no guarantee of zero bill. Existing $10 budget is alert, not cap.

Later separately approved runtime apply then live read-only QA and drift. Actual SSM session, Docker setup, TLS verify-full, separate migration/app DB roles, Flyway 20 migrations and application smoke before any frontend exposure. No production secrets, transfer or production changes. No automatic retry/destroy.

Indicative 24h compute + IPv4 USD1.35 before credits (EC2 ~0.0264/h, RDS ~0.025/h third-party Sydney list estimates, public IPv4 0.005/h official). Excludes storage, RDS surplus CPU, secrets, ECR, backup, transfer and tax. Proposed gross USD5 planning envelope and 24h initial lab, not a cap or approval. Confirm account quote/eligibility, stop review at 24h; separately authorize cleanup/deletion protection changes. No automatic upgrade.
