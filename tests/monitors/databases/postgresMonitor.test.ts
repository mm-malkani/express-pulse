
import { describe, expect, it, vi } from 'vitest';
import { PostgresMonitor } from '../../../src/monitors/databases/PostgresMonitor.js';

describe('PostgresMonitor', () => {
    it('reports up when PostgreSQL responds to the health query', async () => {
        const query = vi.fn().mockResolvedValue({
            rows: [{ '?column?': 1 }],
        });

        const monitor = new PostgresMonitor('postgres', { query });

        const result = await monitor.check();

        expect(result.name).toBe('postgres');
        expect(result.status).toBe('up');
        expect(result.latency).toBeGreaterThanOrEqual(0);
        expect(query).toHaveBeenCalledWith('SELECT 1');
    });

    it('reports down when the query fails', async () => {
        const query = vi.fn().mockRejectedValue(
            new Error('PostgreSQL unavailable'),
        );

        const monitor = new PostgresMonitor('postgres', { query });

        const result = await monitor.check();

        expect(result.name).toBe('postgres');
        expect(result.status).toBe('down');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('reports down when the client is invalid', async () => {
        const monitor = new PostgresMonitor('postgres', null);

        const result = await monitor.check();

        expect(result.status).toBe('down');
        expect(result.name).toBe('postgres');
    });

    it('reports down when the client does not expose query', async () => {
        const monitor = new PostgresMonitor('postgres', {});

        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('does not execute the query when the signal is already aborted', async () => {
        const query = vi.fn().mockResolvedValue({ rows: [] });
        const controller = new AbortController();

        controller.abort();

        const monitor = new PostgresMonitor('postgres', { query });

        const result = await monitor.check({
            signal: controller.signal,
        });

        expect(result.status).toBe('down');
        expect(query).not.toHaveBeenCalled();
    });

    it('reports down when the signal is aborted during the query', async () => {
        const controller = new AbortController();

        const query = vi.fn().mockImplementation(async () => {
            controller.abort();
            return { rows: [] };
        });

        const monitor = new PostgresMonitor('postgres', { query });

        const result = await monitor.check({
            signal: controller.signal,
        });

        expect(result.status).toBe('down');
        expect(query).toHaveBeenCalledOnce();
    });

    it('reports down when query throws synchronously', async () => {
        const query = vi.fn(() => {
            throw new Error('PostgreSQL client error');
        });

        const monitor = new PostgresMonitor('postgres', { query });

        const result = await monitor.check();

        expect(result.status).toBe('down');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });
});
