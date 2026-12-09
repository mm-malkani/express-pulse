
import { describe, it, expect, vi } from 'vitest';
import { ElasticsearchMonitor } from '../../../src/monitors/databases/ElasticsearchMonitor.js';

describe('ElasticsearchMonitor', () => {
    it('reports up when ping succeeds with true', async () => {
        const client = {
            ping: vi.fn().mockResolvedValue(true),
        };

        const monitor = new ElasticsearchMonitor('elasticsearch', client);
        const result = await monitor.check();

        expect(client.ping).toHaveBeenCalledOnce();
        expect(result.name).toBe('elasticsearch');
        expect(result.status).toBe('up');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('reports up when ping succeeds without a return value', async () => {
        const client = {
            ping: vi.fn().mockResolvedValue(undefined),
        };

        const monitor = new ElasticsearchMonitor('elasticsearch', client);
        const result = await monitor.check();

        expect(result.status).toBe('up');
    });

    it('reports down when ping returns false', async () => {
        const client = {
            ping: vi.fn().mockResolvedValue(false),
        };

        const monitor = new ElasticsearchMonitor('elasticsearch', client);
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports down when ping rejects', async () => {
        const client = {
            ping: vi.fn().mockRejectedValue(new Error('Cluster unavailable')),
        };

        const monitor = new ElasticsearchMonitor('elasticsearch', client);
        const result = await monitor.check();

        expect(result.status).toBe('down');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('reports down for an invalid client', async () => {
        const monitor = new ElasticsearchMonitor('elasticsearch', null);
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports down when ping is missing', async () => {
        const monitor = new ElasticsearchMonitor('elasticsearch', {});
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('does not ping when the signal is already aborted', async () => {
        const client = {
            ping: vi.fn(),
        };

        const controller = new AbortController();
        controller.abort();

        const monitor = new ElasticsearchMonitor('elasticsearch', client);
        const result = await monitor.check({ signal: controller.signal });

        expect(client.ping).not.toHaveBeenCalled();
        expect(result.status).toBe('down');
    });

    it('reports down when aborted during ping', async () => {
        let resolvePing!: (value: boolean) => void;

        const pingPromise = new Promise<boolean>((resolve) => {
            resolvePing = resolve;
        });

        const client = {
            ping: vi.fn().mockReturnValue(pingPromise),
        };

        const controller = new AbortController();
        const monitor = new ElasticsearchMonitor('elasticsearch', client);

        const checkPromise = monitor.check({ signal: controller.signal });

        controller.abort();
        resolvePing(true);

        const result = await checkPromise;

        expect(result.status).toBe('down');
    });

    it('reports down when ping throws synchronously', async () => {
        const client = {
            ping: vi.fn(() => {
                throw new Error('Unexpected error');
            }),
        };

        const monitor = new ElasticsearchMonitor('elasticsearch', client);
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports down when ping returns an object with body false', async () => {
        const client = {
            ping: vi.fn().mockResolvedValue({ body: false, statusCode: 503 }),
        };

        const monitor = new ElasticsearchMonitor('elasticsearch', client);
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports up when ping returns an object with body true', async () => {
        const client = {
            ping: vi.fn().mockResolvedValue({ body: true, statusCode: 200 }),
        };

        const monitor = new ElasticsearchMonitor('elasticsearch', client);
        const result = await monitor.check();

        expect(result.status).toBe('up');
    });
});
