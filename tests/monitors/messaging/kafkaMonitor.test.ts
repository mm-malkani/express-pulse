
import { describe, it, expect, vi } from 'vitest';
import { KafkaMonitor } from '../../../src/monitors/messaging/KafkaMonitor.js';

describe('KafkaMonitor', () => {
    it('reports up when metadata is fetched successfully', async () => {
        const client = {
            fetchMetadata: vi.fn().mockResolvedValue(undefined),
        };

        const monitor = new KafkaMonitor('kafka', client);
        const result = await monitor.check();

        expect(client.fetchMetadata).toHaveBeenCalledOnce();
        expect(result.name).toBe('kafka');
        expect(result.status).toBe('up');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('reports down when metadata fetching fails', async () => {
        const client = {
            fetchMetadata: vi.fn().mockRejectedValue(new Error('Broker unavailable')),
        };

        const monitor = new KafkaMonitor('kafka', client);
        const result = await monitor.check();

        expect(result.status).toBe('down');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('reports down for an invalid client', async () => {
        const monitor = new KafkaMonitor('kafka', null);
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports down when fetchMetadata is missing', async () => {
        const monitor = new KafkaMonitor('kafka', {});
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('does not fetch metadata when the signal is already aborted', async () => {
        const client = {
            fetchMetadata: vi.fn(),
        };

        const controller = new AbortController();
        controller.abort();

        const monitor = new KafkaMonitor('kafka', client);
        const result = await monitor.check({ signal: controller.signal });

        expect(client.fetchMetadata).not.toHaveBeenCalled();
        expect(result.status).toBe('down');
    });

    it('reports down when aborted during metadata fetching', async () => {
        let resolveMetadata!: () => void;

        const metadataPromise = new Promise<void>((resolve) => {
            resolveMetadata = resolve;
        });

        const client = {
            fetchMetadata: vi.fn().mockReturnValue(metadataPromise),
        };

        const controller = new AbortController();
        const monitor = new KafkaMonitor('kafka', client);

        const checkPromise = monitor.check({ signal: controller.signal });

        controller.abort();
        resolveMetadata();

        const result = await checkPromise;

        expect(result.status).toBe('down');
    });

    it('reports down when fetchMetadata throws synchronously', async () => {
        const client = {
            fetchMetadata: vi.fn(() => {
                throw new Error('Unexpected error');
            }),
        };

        const monitor = new KafkaMonitor('kafka', client);
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });
});
