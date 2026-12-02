# Sports Session Platform Frontend

React, TypeScript, and Vite foundation for the Host Live Session UI.

## Commands

- `npm run dev` starts the Vite development server.
- `npm run lint` checks the source with Oxlint.
- `npm run test -- --run` runs the frontend tests once.
- `npm run build` type-checks and creates the production build.

During local development, Vite proxies `/api` requests to
`http://localhost:8080` without rewriting the request path.

The Host Live Session Control Room is available at `/sessions/:sessionId`.
REST reads and TanStack Query remain authoritative; Host SSE invalidates relevant
queries with polling fallback. Player View uses snapshot v2 and a separate
Player SSE connection. See [system architecture](../docs/02_SYSTEM_ARCHITECTURE.md)
and [master plan](../docs/01_MASTER_PLAN.md) for current contracts and status.
