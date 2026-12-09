# Changelog

All notable changes to `@mmalk2405/express-pulse` are documented in this file.

## [2.0.0]

### Breaking Changes

- **Minimum Node.js version:** Raised runtime requirement to Node.js `>=22.12.0`.
- **Retired `FirebaseAdminMonitor`:** Removed `FirebaseAdminMonitor` and the `firebase-admin` runtime dependency because the previous implementation only checked `app.options` in memory rather than performing a real connectivity probe.
- **Removed `ws` runtime dependency:** `WsMonitor` now defaults to `globalThis.WebSocket` and accepts an optional injectable `WebSocketImpl` via `WsMonitorOptions`. Callers requiring `ws`-specific features must install `ws` themselves and pass `{ WebSocketImpl: WebSocket }`.
- **Package `exports` enforcement:** Deep internal file paths (such as `dist/middleware.js` or `dist/monitors/*.js`) are replaced by documented package `exports` subpaths.
- **Standardized `ServiceHealth` shape & HTTP status codes:** All monitors return `{ name, status: 'up' | 'down', latency: number }`, and `expressPulse` returns HTTP `503` (instead of `200`) when any service is `'down'` or when `monitors` is empty (`[]`).

### Added

- **Framework-independent core (`./core`):** Extracted `runHealthChecks`, `HealthConfigurationError`, `HealthEngineOptions`, `HealthReport`, `MonitorContext`, `PulseMonitor`, and `ServiceHealth` with zero Express or SDK dependencies.
- **Dual ESM and CommonJS builds:** Added `dist/esm/` and `dist/cjs/` builds with conditional `exports` and separate TypeScript declarations.
- **Category-level monitor subpaths:** Added `./monitors`, `./monitors/databases`, `./monitors/messaging`, `./monitors/cloud`, `./monitors/http`, `./monitors/ai`, `./monitors/infrastructure`, and `./integrations/ws`.
- **Express adapter subpath (`./express`):** Moved `expressPulse` and `ExpressPulseConfig` to `src/adapters/express/` with `express` and `@types/express` marked as optional peer dependencies.
- **Engine features:** Added configurable `timeoutMs` (default `5000`), `concurrency` (default `10`), `AbortSignal` cancellation context, `HealthConfigurationError` validation, and error isolation.
- **Test suite, examples & CI:** Added Vitest unit/integration tests under `tests/`, standalone and Express examples under `examples/`, and GitHub Actions CI for Node 22 and 24.

### Fixed & Hardened

- Standardized all retained monitors to implement `PulseMonitor`, respect `context.signal.aborted`, and use `performance.now()` latency timing.
- `ClaudeMonitor` & `GroqMonitor`: Guarded against non-string/null/undefined API keys before calling `.trim()`.
- `ElasticsearchMonitor`: Handled `{ body: false }` ping responses as `'down'`.
- `GraphQlMonitor`: Validated `data` object presence and treated `errors` as failure only when defined and non-empty (or non-array).
- `S3Monitor`: Added safe response-body cancellation and documented public/presigned URL `HEAD` semantics.
- `DockerMonitor` & `WsMonitor`: Hardened stream/socket lifecycle cleanup on open, error, close, and abort paths.

For upgrade instructions, see [docs/migration-v1-to-v2.md](./docs/migration-v1-to-v2.md).
