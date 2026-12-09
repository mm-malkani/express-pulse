
import { describe, expect, it, vi } from 'vitest';
import { MongoMonitor } from '../../../src/monitors/databases/MongoMonitor.js';

describe('MongoMonitor', () => {
    it('reports up when a Mongoose connection responds to ping', async () => {
        const command = vi.fn().mockResolvedValue({ ok: 1 });

        const monitor = new MongoMonitor('mongodb', {
            connection: {
                db: { command },
            },
        });

        const result = await monitor.check();

        expect(result.name).toBe('mongodb');
        expect(result.status).toBe('up');
        expect(result.latency).toBeGreaterThanOrEqual(0);
        expect(command).toHaveBeenCalledWith({ ping: 1 });
    });

    it('reports up when a native MongoDB client responds to ping', async () => {
        const command = vi.fn().mockResolvedValue({ ok: 1 });
        const db = { command };
        const getDb = vi.fn().mockReturnValue(db);

        const monitor = new MongoMonitor('mongodb', {
            db: getDb,
        });

        const result = await monitor.check();

        expect(result.status).toBe('up');
        expect(getDb).toHaveBeenCalledOnce();
        expect(command).toHaveBeenCalledWith({ ping: 1 });
    });

    it('reports down when the ping command fails', async () => {
        const command = vi.fn().mockRejectedValue(
            new Error('MongoDB unavailable'),
        );

        const monitor = new MongoMonitor('mongodb', {
            connection: {
                db: { command },
            },
        });

        const result = await monitor.check();

        expect(result.name).toBe('mongodb');
        expect(result.status).toBe('down');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('reports down when the client is invalid', async () => {
        const monitor = new MongoMonitor('mongodb', {});

        const result = await monitor.check();

        expect(result.status).toBe('down');
        expect(result.name).toBe('mongodb');
    });

    it('reports down when the database does not expose a command method', async () => {
        const monitor = new MongoMonitor('mongodb', {
            connection: {
                db: {},
            },
        });

        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports down when the native client returns an invalid database', async () => {
        const monitor = new MongoMonitor('mongodb', {
            db: vi.fn().mockReturnValue(null),
        });

        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('does not execute a ping when the signal is already aborted', async () => {
        const command = vi.fn().mockResolvedValue({ ok: 1 });
        const controller = new AbortController();

        controller.abort();

        const monitor = new MongoMonitor('mongodb', {
            connection: {
                db: { command },
            },
        });

        const result = await monitor.check({
            signal: controller.signal,
        });

        expect(result.status).toBe('down');
        expect(command).not.toHaveBeenCalled();
    });

    it('reports down when the signal is aborted during the ping', async () => {
        const controller = new AbortController();

        const command = vi.fn().mockImplementation(async () => {
            controller.abort();
            return { ok: 1 };
        });

        const monitor = new MongoMonitor('mongodb', {
            connection: {
                db: { command },
            },
        });

        const result = await monitor.check({
            signal: controller.signal,
        });

        expect(result.status).toBe('down');
        expect(command).toHaveBeenCalledOnce();
    });
});
