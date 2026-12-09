# SPORTS-AWS Network-only plan candidate

PLAN ONLY. No apply/destroy or production authorization. Base application commit 24e8bfe17e93bd4d3028008fa8205afde3d39d7c. This branch adds only infra/aws files. Design: [NETWORK_DESIGN.md on docs branch](https://github.com/vonghiazzz/sports-session-platform/blob/docs/sports-aws-architecture-plan/docs/aws/NETWORK_DESIGN.md).

- Terraform 1.17.3, AWS provider 6.43.0 (smoke-proven pins).
- Sydney ap-southeast-2 only; isolated 10.20.0.0/16 VPC, two AZs, four subnets, no automatic public IPv4, public route through IGW, private DB route local only.
- No EC2, RDS instance, NAT, EIP, ALB, endpoints, IAM changes or application ingress.
- Expected plan: 19 add, 0 change, 0 destroy, all managed resources in module.network. Implicit VPC defaults created by AWS later are not counted.
- App SG: no inbound; TCP443 outbound to IPv4 internet and TCP5432 to DB SG. DB SG: TCP5432 inbound only from app SG, no explicit outbound. Provider removes default allow-all egress on creation; verify actual rules after any separately authorized apply. Stateful return traffic allowed.
- Preserve default VPC, no data migration, no source edits. No HA claim.
- Use existing sports-dev login and sports-terraform-smoke credential_process. Expected account ID supplied locally using TF_VAR_target_account_id; compare both profiles. Do not print IDs/credentials. Clean isolated checkout, local state only, private plan file. Do not commit state, plans, .terraform, credentials or tfvars. Commit verified provider lockfile only after review; no fabricated lock hashes.
- Run fmt check, init, validate, plan only. Inspect plan addresses/actions, exact rules, no deletes or updates. Save plan/hash locally for review; a new plan and separate approval are required before any future apply. No auto deployment. Plan success does not prove Free Plan provisioning eligibility, quotas or cost. Billing, region confirmation, full CIDR review and least privilege remain open.
