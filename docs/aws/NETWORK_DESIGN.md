# SPORTS-AWS — Network module design / plan gate
2026-12-09 ICT | AWS_NETWORK_RUNTIME_VERIFIED (bounded) | [Index](../09_AWS_MASTER_PLAN.md)

Scope: AWS-03 / AWS-NETWORK-01, isolated Sydney DEV only. Plan-only Terraform candidate created on separate branch feature/sports-aws-network-plan at 64164ddd8caddf4a2fbb1abf2971eabe9a641e03 (eight added infra/aws files only); Owner-approved exact saved-plan applied successfully 19/0/0; no additional apply/destroy authorized. Keep default VPC 172.31.0.0/16 and existing roles untouched. Proposed CIDR must be checked against Mac VPN/OrbStack and planned EOP networks before approval; no peering.

## Proposed topology
| Item | Name or CIDR | AZ |
|---|---|---|
| VPC | sports-dev-vpc / 10.20.0.0/16 | regional |
| Public app subnet A | 10.20.1.0/24 | ap-southeast-2a |
| Public reserved subnet B | 10.20.2.0/24 | ap-southeast-2b |
| Private DB subnet A | 10.20.11.0/24 | ap-southeast-2a |
| Private DB subnet B | 10.20.12.0/24 | ap-southeast-2b |

DNS support/hostnames enabled; auto public IPv4 assignment disabled on all subnets, explicit future EC2 public IP only if approved. One IGW and public route 0.0.0.0/0; private route table local only. Explicit association for all four subnets. DB subnet group spans both private subnets (RDS requirement even for single AZ); no DB instance in network-only plan. AZ 2c available but reserved. One backend and one RDS Single-AZ later, preferably same AZ for lab; this is not HA. No NAT, ALB, endpoint, EIP, IPv6, peering, VPN, DNS domain or flow logs in this initial scope. AWS docs: https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_VPC.WorkingWithRDSInstanceinaVPC.html.

## Security groups / network-only plan contract
Use separate aws_vpc_security_group_ingress_rule/egress_rule resources, not mixed inline rules. App SG has zero inbound initially (SSM-only intent, subject to future instance role and internet reachability); outbound TCP443 to IPv4 internet for HTTPS dependencies and TCP5432 to DB SG. DB SG inbound TCP5432 only from app SG, no explicit outbound rule (stateful response allowed). No 0.0.0.0/0 inbound, SSH, 8080, 5432 or actuator public ingress. No default allow-all egress retained; VPC resolver behavior and eventual DNS/boot/SSM/HTTPS paths validated when compute is introduced. Future public app ingress is separate reviewed change; no application endpoints in this phase.

| Managed resource type | Expected count |
|---|---:|
| aws_vpc | 1 |
| aws_subnet | 4 |
| aws_internet_gateway | 1 |
| aws_route_table | 2 |
| aws_route | 1 |
| aws_route_table_association | 4 |
| aws_security_group | 2 |
| aws_vpc_security_group_ingress_rule | 1 |
| aws_vpc_security_group_egress_rule | 2 |
| aws_db_subnet_group | 1 |
| Total | 19 |

Owner terminal actual plan matches contract: 19 adds, 0 changes, 0 destroys; 19 addresses reviewed. AWS creates implicit VPC resources separately. Tags Project=sports-session-platform, Environment=dev, Purpose=aws-lab, ManagedBy=terraform; no secrets/PII. Use provider region fixed Sydney, Terraform 1.17.3 / AWS provider 6.43.0 proposed initial plan (previous smoke proven), local isolated state, credential_process profile via sports-dev; never commit plan/state/credentials. Design outputs VPC id, public/private subnet ids, SG ids and DB subnet group name. No app IAM/CI roles in first module. Planned repository layout infra/aws/modules/network and infra/aws/environments/dev; candidate on separate branch, docs branch remains docs-only. Local fmt/init/validate/plan PASS. Generated lockfile exists locally; SHA256 reported 0e14f07bc8fb549b74199a94bd529fd9a4223f8ba752705c638d014514e44594; contents not independently inspected or committed.

## Acceptance / cost / rollback
1. Owner screenshot confirms assigned Sydney region, budget $10 OK/current $0, unfiltered Cost Explorer Dec 1–9 daily $0; Owner reports $200 remaining credit. Gross charges/credit treatment, current Free Plan status and later EC2/RDS quotes not independently verified. Published RDS Free Plan class db.t4g.micro; Owner CLI EC2 FreeTierEligible includes t3.small/micro, c7i-flex.large, m7i-flex.large, not t3.medium. Flex AZ availability/cost not yet checked. Do not upgrade. Network-only core VPC configuration has no dedicated paid gateway/IP/instance; future IPv4 $0.005/h gross (https://aws.amazon.com/vpc/pricing/). Check actual pricing/quotas; no guarantee of zero total account cost.
2. Owner CLI visible Mac routes, default VPC and 12 Docker IPv4 CIDRs do not overlap proposed CIDR; future/VPN/EOP networks not certified; MFA recovery and operator scope reviewed. Separate later Terraform/CI/runtime roles, do not mutate AccountFullAccessRole. No creation permission proven by catalog or plan.
3. Completed bounded actual plan gate: exact candidate, account match between profiles, fmt/init/validate, 19 adds/0 changes/0 destroys, expected addresses and explicit rules reviewed from Owner terminal. Plan SHA256 reported: 6a5b45160d5e5ffc210b45b5526123f4f1968c32d07d04a81ccbe9254c6ea332. Binary plan not independently accessed, lockfile contents pending; actual effective rules and implicit AWS defaults must be verified post-apply if separately authorized. Exact approved saved plan applied successfully; observed creation capability verified only for these 19 resources. No additional apply or destroy authorized.
4. Owner approved exact network-only plan; all final checks PASS and apply 19 added/0 changed/0 destroyed per full terminal output. State count 19 and restricted local backup PASS reported; live inventory confirms both new and default VPC available. No reapply or destroy. Owner terminal reports live read-only QA N01–N13 all PASS: state 19, backup byte match, VPC, four subnets, no auto public IPv4, IGW count, public and private route associations/routes, app ingress absent, exact app egress and DB SG rule tuples, DB subnet group membership/status, Terraform normal plan exit 0. No additional apply. Scope excludes actual traffic, DNS/NACL/default SG inspection, attachment health beyond script, and unmodeled resources; no full security certification. Never delete default/shared VPC. No EC2/RDS instance, runtime, data migration or production authorization.
