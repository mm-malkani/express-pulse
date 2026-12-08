/**
 * Express adapter example for @mmalk2405/express-pulse.
 *
 * Prerequisites:
 *   npm run build
 *   npm install express
 *
 * Run with Node 22.12+:
 *   node examples/express/server.ts
 */
import express from 'express';
import { expressPulse } from '@mmalk2405/express-pulse/express';
import { MongoMonitor } from '@mmalk2405/express-pulse/monitors/databases';

const app = express();

// Caller-owned client: simulate a MongoDB client with a 50ms ping.
const mockMongoClient = {
    db: () => ({
        command: async () => new Promise<void>((resolve) => setTimeout(resolve, 50)),
    }),
};

app.use(
    expressPulse({
        endpoint: '/api/health',
        timeoutMs: 3000,
        concurrency: 5,
        monitors: [new MongoMonitor('Primary-MongoDB', mockMongoClient)],
    }),
);

app.listen(3000, () => {
    console.log('Express health-check server running on http://localhost:3000/api/health');
});
