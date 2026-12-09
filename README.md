# @mmalk2405/express-pulse

A lightweight, framework-independent health-check engine for Node.js with zero runtime dependencies and an optional Express.js middleware adapter.

## ⚡ Live Playground
Want to see it in action before installing? Test all database, AI, and infrastructure monitors in real-time using our Next.js sandbox:

👉 [**Launch express-pulse Playground**](https://pulse-playground-black.vercel.app)

## Features

- **Framework-Independent Core:** Run concurrent health checks in any Node.js service, worker, CLI, or HTTP framework via `runHealthChecks`.
- **Zero Runtime Dependencies:** Ships with `{}` runtime `dependencies`. Bring your own database or messaging clients.
- **Optional Express Adapter:** `express` and `@types/express` are optional peer dependencies (`^4.0.0 || ^5.0.0`).
- **Dual ESM & CommonJS Builds:** Full TypeScript declarations and conditional `exports` for both `import` and `require`.
- **Bounded Concurrency & Timeouts:** Configurable `concurrency` (default `10`), per-monitor `timeoutMs` (default `5000`), `AbortSignal` propagation, error isolation, and deterministic result ordering.

## Requirements

- **Node.js `>=22.12.0`** (uses native `fetch`, `AbortController`, `performance.now()`, and `globalThis.WebSocket`).

## Installation

### Core + Built-In Monitors (No Express Required)

```bash
npm install @mmalk2405/express-pulse
```

### With Express Adapter

```bash
npm install @mmalk2405/express-pulse express
# For TypeScript projects using Express:
npm install -D @types/express
```

## Quick Start

### Standalone Core (Framework-Independent)

```typescript
import {
  runHealthChecks,
  type MonitorContext,
  type PulseMonitor,
  type ServiceHealth,
} from '@mmalk2405/express-pulse/core';
import { HttpMonitor } from '@mmalk2405/express-pulse/monitors/http';

class CustomMonitor implements PulseMonitor {
  async check(context?: MonitorContext): Promise<ServiceHealth> {
    const start = performance.now();
    if (context?.signal.aborted) {
      return { name: 'custom', status: 'down', latency: 0 };
    }
    return {
      name: 'custom',
      status: 'up',
      latency: Math.round(performance.now() - start),
    };
  }
}

const report = await runHealthChecks(
  [new CustomMonitor(), new HttpMonitor('Upstream-API', 'https://example.com/health')],
  { timeoutMs: 3000, concurrency: 5 },
);

console.log(report);
```

### Express Adapter

```typescript
import express from 'express';
import { MongoClient } from 'mongodb';
import { expressPulse } from '@mmalk2405/express-pulse/express';
import { MongoMonitor, RedisMonitor } from '@mmalk2405/express-pulse/monitors/databases';

const app = express();
const mongoClient = new MongoClient('mongodb://localhost:27017');
await mongoClient.connect();

app.use(
  expressPulse({
    endpoint: '/health', // Optional: defaults to '/health'
    timeoutMs: 5000,     // Optional: defaults to 5000
    concurrency: 10,     // Optional: defaults to 10
    monitors: [
      new MongoMonitor('Primary-DB', mongoClient),
      // new RedisMonitor('Cache', redisClient),
    ],
  }),
);

app.listen(3000);
```

## Health Report & Timeout Behavior

`runHealthChecks(monitors, options)` returns a `HealthReport`:

```json
{
  "status": "ok",
  "timestamp": "2026-12-06T00:00:00.000Z",
  "services": [
    {
      "name": "Primary-DB",
      "status": "up",
      "latency": 12
    }
  ]
}
```

- **Status mapping:** `status` is `'ok'` (HTTP `200` in `expressPulse`) only when at least one monitor is configured and all services report `'up'`. If any service reports `'down'`, or if `monitors` is empty (`[]`), `status` is `'error'` (HTTP `503` in `expressPulse`).
- **Configuration validation:** Invalid `timeoutMs` (must be an integer between `1` and `2147483647`), invalid `concurrency` (must be a positive integer), or a non-array `monitors` value throws `HealthConfigurationError` (forwarded to `next(error)` in `expressPulse`).
- **Timeouts & error isolation:** Each monitor receives an `AbortSignal` via `context.signal`. If a monitor throws, rejects, returns a malformed result, or exceeds `timeoutMs`, its signal is aborted and it is recorded as `'down'` without crashing other checks.

## Built-In Monitors

### Databases (`@mmalk2405/express-pulse/monitors/databases`)
- `MongoMonitor` — Native MongoDB (`client.db().command({ ping: 1 })`) and Mongoose (`client.connection.db`).
- `RedisMonitor` — `node-redis` (`isReady`) and `ioredis` (`status === 'ready'`), verifying `PING` returns `'PONG'`.
- `PostgresMonitor` — `pg`-compatible client (`client.query('SELECT 1')`).
- `MysqlMonitor` — `mysql2` promise or callback client (`client.promise().query('SELECT 1')`).
- `MssqlMonitor` — `mssql` `ConnectionPool` (`client.request().query('SELECT 1')`) or direct `.query('SELECT 1')`.
- `ElasticsearchMonitor` — `@elastic/elasticsearch` client (`client.ping()`).

### Messaging (`@mmalk2405/express-pulse/monitors/messaging`)
- `KafkaMonitor` — Client exposing `client.fetchMetadata()`.
- `RabbitMqMonitor` — `amqplib`-compatible connection (`createChannel()` followed by `channel.close()`).

### Cloud (`@mmalk2405/express-pulse/monitors/cloud`)
- `S3Monitor` — Unauthenticated HTTP `HEAD` probe via native `fetch`. **Limitation:** Intended only for public buckets or presigned URLs; private S3 buckets return `403 Forbidden` and report `'down'`. Does not use or bundle an AWS SDK.

### HTTP & GraphQL (`@mmalk2405/express-pulse/monitors/http`)
- `HttpMonitor` — HTTP `GET` probe via native `fetch` (cancels response body).
- `GraphQlMonitor` — HTTP `POST` query (default `'{ __typename }'`), verifying HTTP `ok`, object `data`, and no non-empty/non-undefined `errors`.

### AI (`@mmalk2405/express-pulse/monitors/ai`)
- `OpenAIMonitor` — `GET https://api.openai.com/v1/models` with Bearer API key.
- `GeminiMonitor` — `GET https://generativelanguage.googleapis.com/v1beta/models` with `x-goog-api-key`.
- `GroqMonitor` — `GET https://api.groq.com/openai/v1/models` with Bearer API key.
- `ClaudeMonitor` — `POST https://api.anthropic.com/v1/messages` with an empty JSON body, treating HTTP `400` (request validation reached) as `'up'`.

### Infrastructure (`@mmalk2405/express-pulse/monitors/infrastructure`)
- `DockerMonitor` — `GET /_ping` over Unix socket (default `/var/run/docker.sock`) via `node:http`.

## WebSocket Integration (`@mmalk2405/express-pulse/integrations/ws`)

`WsMonitor` defaults to Node's native `globalThis.WebSocket` with zero external dependencies, and supports injecting a custom implementation (such as `ws`) when needed:

```typescript
import { WsMonitor } from '@mmalk2405/express-pulse/integrations/ws';

// Default: uses globalThis.WebSocket
const nativeWs = new WsMonitor('Realtime-WS', 'wss://example.com/ws');

// Optional: inject an alternative WebSocket implementation (e.g. 'ws')
// import WebSocket from 'ws';
// const customWs = new WsMonitor('Realtime-WS', 'wss://example.com/ws', { WebSocketImpl: WebSocket });
```

## Caller-Owned Client Lifecycle

Monitors accept initialized, caller-owned clients and never create or close application connection pools. Note that database and messaging drivers generally do not accept `AbortSignal` for in-flight pings; `runHealthChecks` still bounds overall check latency via `timeoutMs`.

## Package Entry Points

| Import Path | Purpose |
| :--- | :--- |
| `@mmalk2405/express-pulse` | Backward-compatible root barrel (core, Express adapter, all monitors, `WsMonitor`) |
| `@mmalk2405/express-pulse/core` | Framework-independent `runHealthChecks`, `HealthConfigurationError`, core types |
| `@mmalk2405/express-pulse/express` | Express middleware `expressPulse` and `ExpressPulseConfig` |
| `@mmalk2405/express-pulse/monitors` | All 16 built-in monitors |
| `@mmalk2405/express-pulse/monitors/databases` | Database & cache monitors |
| `@mmalk2405/express-pulse/monitors/messaging` | Messaging monitors |
| `@mmalk2405/express-pulse/monitors/cloud` | Cloud monitors (`S3Monitor`) |
| `@mmalk2405/express-pulse/monitors/http` | HTTP & GraphQL monitors |
| `@mmalk2405/express-pulse/monitors/ai` | AI provider monitors |
| `@mmalk2405/express-pulse/monitors/infrastructure` | Infrastructure monitors (`DockerMonitor`) |
| `@mmalk2405/express-pulse/integrations/ws` | `WsMonitor` and `WsMonitorOptions` |

## Development & Testing

```bash
npm ci
npm run typecheck
npm run build
npm test
```

## Documentation

- [Changelog](./CHANGELOG.md)
- [v1 to v2 Migration Guide](./docs/migration-v1-to-v2.md)
- [Examples](./examples/)

## License

MIT
