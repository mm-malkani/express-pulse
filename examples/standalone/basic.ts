/**
 * Standalone framework-independent core example for @mmalk2405/express-pulse.
 *
 * Prerequisites:
 *   npm run build
 *
 * Run with Node 22.12+ (no Express or optional SDKs required):
 *   node examples/standalone/basic.ts
 */
import {
    runHealthChecks,
    type MonitorContext,
    type PulseMonitor,
    type ServiceHealth,
} from '@mmalk2405/express-pulse/core';

class InMemoryCacheMonitor implements PulseMonitor {
    private readonly name: string;

    constructor(name: string) {
        this.name = name;
    }

    async check(context?: MonitorContext): Promise<ServiceHealth> {
        const startedAt = performance.now();

        if (context?.signal.aborted) {
            return {
                name: this.name,
                status: 'down',
                latency: Math.round(performance.now() - startedAt),
            };
        }

        return {
            name: this.name,
            status: 'up',
            latency: Math.round(performance.now() - startedAt),
        };
    }
}

const report = await runHealthChecks(
    [new InMemoryCacheMonitor('InMemory-Cache')],
    { timeoutMs: 2000, concurrency: 4 },
);

console.log(JSON.stringify(report, null, 2));
