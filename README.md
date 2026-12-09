# Sports Session & Player Management Platform

Badminton doubles session management: Host controls courts, participants, match plans, ratings, finance and audit; Player View joins through QR and receives realtime state and turn notifications. React/TypeScript/Vite on Vercel, Spring Boot/Java 25 on Render, PostgreSQL on Supabase. IAM integration is a future design, not verified production authentication.

## Documentation

- [01 Master Plan](docs/01_MASTER_PLAN.md) — requirements, current checkpoint and next task.
- [02 System Architecture](docs/02_SYSTEM_ARCHITECTURE.md) — domain, API, database, realtime, security and IAM design.
- [03 Testing and Quality](docs/03_TESTING_AND_QUALITY.md) — test gates, evidence, UAT and load tests.
- [04 Deployment and Operations](docs/04_DEPLOYMENT_AND_OPERATIONS.md) — environment, deployment, monitoring and rollback.
- [05 Changelog and Decisions](docs/05_CHANGELOG_AND_DECISIONS.md) — historical releases, original decisions and provenance.
- [09 AWS Master Plan](docs/09_AWS_MASTER_PLAN.md) — independent AWS DEV architecture, compatibility, operations/FinOps and decision ledger; production migration not authorized.

## Local development

- Java 25, Maven, PostgreSQL configured for the backend; Node 22 (CI) for frontend.
- From `backend/`, configure a local datasource per the operations runbook and run `mvn spring-boot:run`. Default backend port 8080. Never point tests at production by default.
- From `frontend/`, run `npm ci` then `npm run dev`. Vite proxies `/api` to localhost:8080. Test with `npm run test:run`, lint with `npm run lint`, build with `npm run build`.
- Load tooling: [scripts/load/README.md](scripts/load/README.md). Frontend commands: [frontend/README.md](frontend/README.md).

## Developer / AI handoff

Read the Master Plan checkpoint first, then verify current main, open PR, CI and deployment. Consult architecture and quality sections for the task. Code and verified test/runtime evidence outrank documentation; historical releases do not imply current state. After each task, update relevant docs, test, create a PR, merge only after gates pass and deploy only when required. Avoid repetitive Preview/production builds.
