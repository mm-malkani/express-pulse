# Migration Guide: v1 to v2

`@mmalk2405/express-pulse` v2.0.0 refactors the library into a framework-independent health-check core with Express as an optional adapter, dual ESM/CommonJS builds, and zero runtime dependencies.

## Summary of Breaking Changes

1. **Node.js `>=22.12.0` required.**
2. **`FirebaseAdminMonitor` and `firebase-admin` removed.**
3. **`ws` removed from runtime dependencies** (`WsMonitor` defaults to `globalThis.WebSocket`).
4. **Internal `dist/` deep imports removed** in favor of package `exports` subpaths.
5. **Standardized health response & HTTP `503` on failure:** Failed monitors and empty monitor lists now return `status: 'error'` and HTTP `503` (instead of `200`).
6. **Express & `@types/express` are optional peer dependencies.**

---

## 1. Node.js & Installation

Ensure your runtime is **Node.js `>=22.12.0`**.

- **Core / standalone users (no Express):**
  ```bash
  npm install @mmalk2405/express-pulse
  ```
- **Express users:**
  ```bash
  npm install @mmalk2405/express-pulse express
  # If using TypeScript:
  npm install -D @types/express
  ```

---

## 2. Updated Imports

Root imports from `@mmalk2405/express-pulse` continue to work for `expressPulse`, `WsMonitor`, core types/functions, and all 16 retained monitors. For minimal bundles and explicit boundaries, prefer subpath imports:

### Before (v1)
```typescript
import { expressPulse, MongoMonitor, PulseMonitor } from '@mmalk2405/express-pulse';
```

### After (v2 — Express)
```typescript
import { expressPulse } from '@mmalk2405/express-pulse/express';
import { MongoMonitor } from '@mmalk2405/express-pulse/monitors/databases';
import type { PulseMonitor } from '@mmalk2405/express-pulse/core';
```

### After (v2 — Core-Only / Framework-Independent)
```typescript
import { runHealthChecks, type PulseMonitor } from '@mmalk2405/express-pulse/core';
import { HttpMonitor } from '@mmalk2405/express-pulse/monitors/http';

const report = await runHealthChecks([
  new HttpMonitor('API', 'https://example.com/health'),
]);
```

### Deep Imports Removed
Any v1 imports targeting internal paths such as `@mmalk2405/express-pulse/dist/middleware.js` or `@mmalk2405/express-pulse/dist/monitors/MongoMonitor.js` are no longer supported. Use the documented `exports` subpaths:

- `@mmalk2405/express-pulse`
- `@mmalk2405/express-pulse/core`
- `@mmalk2405/express-pulse/express`
- `@mmalk2405/express-pulse/monitors`
- `@mmalk2405/express-pulse/monitors/databases`
- `@mmalk2405/express-pulse/monitors/messaging`
- `@mmalk2405/express-pulse/monitors/cloud`
- `@mmalk2405/express-pulse/monitors/http`
- `@mmalk2405/express-pulse/monitors/ai`
- `@mmalk2405/express-pulse/monitors/infrastructure`
- `@mmalk2405/express-pulse/integrations/ws`

---

## 3. WebSocket (`WsMonitor`) Migration

`WsMonitor` has moved to `@mmalk2405/express-pulse/integrations/ws` (and remains re-exported from the root package `.`).

- `new WsMonitor(name, url)` now uses Node's native `globalThis.WebSocket` by default.
- If you rely on `ws`-specific options or behavior, install `ws` and inject it via `WebSocketImpl`:

```typescript
import WebSocket from 'ws';
import { WsMonitor } from '@mmalk2405/express-pulse/integrations/ws';

const monitor = new WsMonitor('WebSocket', 'wss://example.com/ws', {
  WebSocketImpl: WebSocket,
});
```

---

## 4. `FirebaseAdminMonitor` Retirement

`FirebaseAdminMonitor` has been **removed** in v2.0.0. In v1, it only inspected `app.options` in memory and did not verify network connectivity or credentials.

If you need Firebase health checks, implement a custom `PulseMonitor` that performs a concrete check against the specific Firebase service your application uses (for example, Firestore, Realtime Database, or Auth).

---

## 5. Caller-Owned Clients & `S3Monitor` Semantics

- **Caller-owned clients:** Database and messaging monitors still accept initialized caller-owned clients and never create or close connection pools. Because most drivers do not cancel in-flight queries on `AbortSignal`, `runHealthChecks` enforces `timeoutMs` (default `5000`) at the engine level.
- **`S3Monitor`:** Performs an unauthenticated HTTP `HEAD` request against the configured URL. It is intended for public buckets or presigned URLs only; private S3 buckets return `403` and report `'down'`.
