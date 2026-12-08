import { describe, it, expect, vi } from 'vitest';
import { runHealthChecks } from '../../src/core/engine/healthEngine.js';
import type {
    MonitorContext,
    PulseMonitor,
    ServiceHealth,
} from '../../src/core/types/health.js';

describe('runHealthChecks', () => {
    it('returns an OK report when all monitors are healthy', async () => {
        const monitors: PulseMonitor[] = [
            {
                check: async () => ({
                    name: 'database',
                    status: 'up',
                    latency: 10,
                }),
            },
        ];

        const report = await runHealthChecks(monitors);

        expect(report.status).toBe('ok');
        expect(report.services).toHaveLength(1);
        expect(report.services[0]?.status).toBe('up');
    });

    it('isolates monitor failures', async () => {
        const monitors: PulseMonitor[] = [
            {
                check: async () => {
                    throw new Error('Database unavailable');
                },
            },
            {
                check: async () => ({
                    name: 'redis',
                    status: 'up',
                    latency: 5,
                }),
            },
        ];

        const report = await runHealthChecks(monitors);

        expect(report.status).toBe('error');
        expect(report.services).toHaveLength(2);
        expect(report.services[0]?.status).toBe('down');
        expect(report.services[1]?.status).toBe('up');
    });

    it('preserves a monitor name when its check throws', async () => {
        const monitor = Object.assign(
            {
                check: async (): Promise<ServiceHealth> => {
                    throw new Error('Database unavailable');
                },
            },
            { name: 'database' },
        );

        const report = await runHealthChecks([monitor]);

        expect(report.services[0]?.name).toBe('database');
        expect(report.services[0]?.status).toBe('down');
    });

    it('marks a monitor as down when it times out', async () => {
        const monitors: PulseMonitor[] = [
            {
                check: () =>
                    new Promise<ServiceHealth>(() => {
                        // Intentionally never resolves.
                    }),
            },
        ];

        const report = await runHealthChecks(monitors, {
            timeoutMs: 50,
        });

        expect(report.status).toBe('error');
        expect(report.services[0]?.status).toBe('down');
    });

    it('aborts the monitor signal when its timeout expires', async () => {
        let receivedSignal: AbortSignal | undefined;

        const monitor: PulseMonitor = {
            check: (context?: MonitorContext) => {
                receivedSignal = context?.signal;

                return new Promise<ServiceHealth>(() => {
                    // Intentionally never resolves.
                });
            },
        };

        await runHealthChecks([monitor], { timeoutMs: 20 });

        expect(receivedSignal).toBeInstanceOf(AbortSignal);
        expect(receivedSignal?.aborted).toBe(true);
    });

    it('passes an AbortSignal to the monitor', async () => {
        let receivedSignal: AbortSignal | undefined;

        const check = vi.fn(
            async (context?: MonitorContext): Promise<ServiceHealth> => {
                receivedSignal = context?.signal;

                return {
                    name: 'database',
                    status: 'up',
                    latency: 1,
                };
            },
        );

        await runHealthChecks([{ check }]);

        expect(receivedSignal).toBeInstanceOf(AbortSignal);
    });

    it('rejects a zero timeout', async () => {
        await expect(
            runHealthChecks([], { timeoutMs: 0 }),
        ).rejects.toThrow('timeoutMs must be an integer');
    });

    it('rejects a timeout above the Node.js timer limit', async () => {
        await expect(
            runHealthChecks([], { timeoutMs: 2_147_483_648 }),
        ).rejects.toThrow('timeoutMs must be an integer');
    });

    it('rejects a non-integer timeout', async () => {
        await expect(
            runHealthChecks([], { timeoutMs: 1.5 }),
        ).rejects.toThrow('timeoutMs must be an integer');
    });

    it('rejects invalid concurrency', async () => {
        await expect(
            runHealthChecks([], { concurrency: 0 }),
        ).rejects.toThrow('concurrency must be a positive integer');
    });

    it('rejects non-integer concurrency', async () => {
        await expect(
            runHealthChecks([], { concurrency: 1.5 }),
        ).rejects.toThrow('concurrency must be a positive integer');
    });

    it('rejects a non-array monitor collection', async () => {
        await expect(
            runHealthChecks(null as unknown as PulseMonitor[]),
        ).rejects.toThrow('monitors must be an array');
    });

    it('marks malformed monitor responses as down', async () => {
        const monitors: PulseMonitor[] = [
            {
                check: async () => ({
                    name: 'database',
                    status: 'unknown',
                    latency: 1,
                } as unknown as ServiceHealth),
            },
        ];

        const report = await runHealthChecks(monitors);

        expect(report.status).toBe('error');
        expect(report.services[0]?.status).toBe('down');
    });

    it('returns an error report when no monitors are configured', async () => {
        const report = await runHealthChecks([]);

        expect(report.status).toBe('error');
        expect(report.services).toHaveLength(0);
    });

    it('does not run more monitors concurrently than configured', async () => {
        let activeChecks = 0;
        let maximumActiveChecks = 0;

        const monitors: PulseMonitor[] = Array.from(
            { length: 6 },
            (_, index) => ({
                check: async () => {
                    activeChecks++;
                    maximumActiveChecks = Math.max(
                        maximumActiveChecks,
                        activeChecks,
                    );

                    await new Promise((resolve) =>
                        setTimeout(resolve, 20),
                    );

                    activeChecks--;

                    return {
                        name: `service-${index + 1}`,
                        status: 'up',
                        latency: 1,
                    };
                },
            }),
        );

        const report = await runHealthChecks(monitors, {
            concurrency: 2,
        });

        expect(report.status).toBe('ok');
        expect(report.services).toHaveLength(6);
        expect(maximumActiveChecks).toBe(2);
    });

    it('preserves the original monitor order with limited concurrency', async () => {
        const monitors: PulseMonitor[] = [
            {
                check: async () => {
                    await new Promise((resolve) =>
                        setTimeout(resolve, 30),
                    );

                    return {
                        name: 'first',
                        status: 'up',
                        latency: 1,
                    };
                },
            },
            {
                check: async () => ({
                    name: 'second',
                    status: 'up',
                    latency: 1,
                }),
            },
            {
                check: async () => ({
                    name: 'third',
                    status: 'up',
                    latency: 1,
                }),
            },
        ];

        const report = await runHealthChecks(monitors, {
            concurrency: 2,
        });

        expect(report.services.map((service) => service.name)).toEqual([
            'first',
            'second',
            'third',
        ]);
    });
});
