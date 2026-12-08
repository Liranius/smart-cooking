# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository overview

Smart Cooking is a **pnpm 12 monorepo** (Turborepo) containing a cooking-planning PWA. The frontend holds all business data in SQLite Wasm. The NestJS backend is a stateless LLM gateway.

```
apps/
├── web/   # React 18 + Vite 7 + TypeScript (ESM)
└── api/   # NestJS 11 + Node 24 (CommonJS)
packages/
├── shared-types/   # TS interfaces — the contract between web and api
├── recipe-schema/  # Zod schemas for LLM I/O parsing
├── scheduler/      # RCPSP List Scheduling algorithm (pure functions)
└── sqlite-schema/  # SQLite DDL strings + row types
```

**Core design rule**: business data lives only in the browser (SQLite Wasm). The backend has no database, no ORM — it only authenticates, proxies LLM calls, and injects the DeepSeek API key.

## Common commands

```bash
# Install
pnpm install --frozen-lockfile

# Build all packages. Root checks and filtered package commands build their own prerequisites.
pnpm build          # turbo run build

# Type-check all
pnpm typecheck      # workspace packages and root knowledge tests

# Lint all
pnpm lint           # root type-aware Oxlint config, including workspace packages

# Test all
pnpm test           # workspace suites and root knowledge tests

# Full CI check, including production-preview browser smoke
# First install Chromium as described in README.md.
pnpm check:ci

# Run a single package command
pnpm --filter @smart-cooking/scheduler test
pnpm --filter @smart-cooking/api typecheck
pnpm --filter @smart-cooking/web dev

# Start API (port 3001, bound to 127.0.0.1)
pnpm --filter @smart-cooking/api start:dev
# Start web (port 5173, proxies /smart-cooking/api to 3001)
pnpm --filter @smart-cooking/web dev

# Clean all build artifacts
pnpm clean
```

## Architecture notes

### API module structure (NestJS)

```
apps/api/src/
├── main.ts              # bootstrap: cookie-parser, Swagger (non-prod only), GlobalExceptionFilter
├── app.module.ts
├── common/filters/      # GlobalExceptionFilter
├── config/              # env validation (joi)
└── modules/
    ├── auth/            # JWT (httpOnly cookie) + argon2, single-user
    ├── health/
    ├── llm/             # Provider abstraction: DeepSeek / OpenAI / Claude
    └── recipe/          # POST /recipes/parse, POST /recipes/refine
```

- Auth is single-user: credentials stored in env vars (`OWNER_USERNAME`, `OWNER_PASSWORD_HASH`), no registration flow.
- LLM module uses `openai` SDK in compatible mode for DeepSeek/OpenAI, and `@anthropic-ai/sdk` for Claude.
- Swagger UI mounts at `/docs` only in non-production.
- The API is **CommonJS** (`"type": "commonjs"`) — the only CJS package in the repo. Import with `import` syntax (NestJS handles the transpilation), but don't use top-level `await`.

### Frontend structure (React + Vite)

```
apps/web/src/
├── pages/       # today, recipes, ingredients, history, resources, settings, login
├── components/  # ui/ (shadcn/ui base) + business components
├── db/          # SQLite Wasm Worker, repositories, migrations
├── stores/      # Zustand (auth, theme, today)
├── api/         # fetch wrappers for the NestJS backend
├── hooks/       # React hooks
└── lib/         # utilities
```

- Vite is configured with `base: '/smart-cooking/'` and React Router uses `basename="/smart-cooking"`.
- SQLite runs in a Web Worker via **Comlink**. Use the original OPFS layout for existing databases. When synchronous handles are unsupported, the worker can persist a SQLite image in IndexedDB. Wait for transaction completion before acknowledging a change. Never switch stores on a lock, access error or corrupt database.
- All data export/import uses standard SQLite format (`.sqlite3` files).

### Scheduler package (pure functions)

Located in `packages/scheduler/src/`:

- `list-scheduler.ts` — RCPSP List Scheduling with Critical Path priority
- `graph.ts` — dependency graph construction and critical path calculation
- `resource-pool.ts` — resource availability tracking (supports mutually exclusive equipment like microwave/oven combos)
- `types.ts` / `validators.ts` / `errors.ts` — types, resource validation and error classes

The scheduler is a pure function of recipes and resources. Its only workspace dependency is `@smart-cooking/shared-types`, imported with `import type`.

For durable project knowledge, follow [project-knowledge](.agents/skills/project-knowledge/SKILL.md) and [the local setup and review guide](docs/project-knowledge.md). Keep the existing environment file protection enabled.

## Code conventions

- **EditorConfig**: 2-space indent, LF line endings, UTF-8, trailing whitespace trimmed (except markdown)
- **Oxlint + Oxfmt** use the root `.oxlintrc.json` and `.oxfmtrc.json`. See `docs/engineering-maintenance.md` for tool choices and exceptions.
- **TypeScript**: strict mode, project references (`tsconfig.json` with `"references"`), `tsc -b` for incremental builds
- **Testing** uses Vitest for the API, Web client, scheduler and knowledge tools. Playwright runs `apps/web/e2e/*.pw.ts` against production builds.
- **Imports**: workspace packages referenced as `"workspace:*"` in package.json, imported by their `@smart-cooking/*` name
- **NestJS API**: use Zod (not class-validator) for request validation; `joi` only for environment variable validation in `config/`
- **Vibe coding engineering**: team engineering practices for AI-assisted development are documented in `docs/VIBE_CODING_ENGINEERING.md` — covers personal workflow, team quality gates, CI agents, knowledge infrastructure, and onboarding
