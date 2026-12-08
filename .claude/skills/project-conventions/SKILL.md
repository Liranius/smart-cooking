---
name: project-conventions
description: Smart Cooking architecture rules, code conventions, and design constraints. Apply when writing or reviewing any code in this repository.
user-invocable: false
---

## Core design principles (non-negotiable)

1. **Data lives in the browser**: All business data stored in SQLite Wasm. No backend database, no ORM. The NestJS API is stateless.
2. **Backend is LLM Gateway only**: Auth + proxy + validate + inject DeepSeek key. Never add business logic or persistence to the API.
3. **Type-driven contracts**: Cross-package interfaces defined in `packages/shared-types/`. Zod schemas for I/O validation in `packages/recipe-schema/`. Use `@smart-cooking/shared-types` for shared TS types, not duplication.
4. **Scheduler is pure functions**: Keep the RCPSP algorithm free of side effects and framework dependencies. Import domain types from `@smart-cooking/shared-types` with `import type`.
5. **Immutable history**: Generated recipes and past cooking sessions cannot be modified after creation.

## Technology locks (do not introduce alternatives)

| Concern            | Locked Choice                                | Notes                               |
| ------------------ | -------------------------------------------- | ----------------------------------- |
| Package manager    | pnpm 12 workspace + Turborepo                | No npm/yarn                         |
| Frontend           | React 18 + Vite 7 + TypeScript (ESM)         | `base: '/smart-cooking/'`           |
| Styling            | Tailwind CSS + shadcn/ui                     | `darkMode: 'class'`                 |
| State              | Zustand (client) + TanStack Query (server)   | No Redux                            |
| Forms              | React Hook Form + Zod                        |                                     |
| Routing            | React Router v7                              | `basename="/smart-cooking"`         |
| PWA                | vite-plugin-pwa (Workbox)                    |                                     |
| DB                 | @sqlite.org/sqlite-wasm                      | OPFS or a SQLite image in IndexedDB |
| Backend            | NestJS 11 (CommonJS!)                        | Only CJS package in repo            |
| Auth               | JWT httpOnly cookie + argon2                 | Single-user only                    |
| Backend validation | Zod                                          | NOT class-validator                 |
| LLM SDK            | openai SDK (compat mode) + @anthropic-ai/sdk |                                     |
| Testing            | Vitest                                       | No Jest                             |
| Linting            | Type-aware Oxlint + Oxfmt                    |                                     |

## Code conventions

- 2-space indent, LF, UTF-8 (`.editorconfig`)
- NestJS API uses Zod for request validation, `joi` only for env variable validation in `config/`
- NestJS API is **CommonJS** (`"type": "commonjs"`) — the only CJS package. Don't use top-level `await` there.
- Web app is **ESM** (`"type": "module"`)
- SQLite runs in a Web Worker via **Comlink** — never access SQLite directly on the main thread
- API listens on `127.0.0.1:3001`, not `0.0.0.0` (Nginx reverse-proxies to it)
- Swagger UI mounts at `/docs` only in non-production environments

## Package dependency flow

```
web ──→ shared-types, recipe-schema, scheduler, sqlite-schema
api ──→ shared-types, recipe-schema
scheduler ──→ shared-types (types only)
```

- `scheduler` consumes shared domain types and runs without a browser DOM.
- `shared-types` is the foundational layer — changes there affect both apps
- Shared lint and format policies are in the root `.oxlintrc.json` and `.oxfmtrc.json`.
