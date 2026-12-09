
import { describe, expect, it, vi } from 'vitest';
import { MysqlMonitor } from '../../../src/monitors/databases/MysqlMonitor.js';
import { MonitorContext } from '../../../src/core/types/health.js';

describe('MysqlMonitor', () => {
    it('supports a MySQL2 Promise client', async () => {
        const client = {
            query: vi.fn().mockResolvedValue([
                [{ result: 1 }],
                [],
            ]),
        };

        const health = await new MysqlMonitor('mysql', client).check();

        expect(client.query).toHaveBeenCalledWith('SELECT 1');
        expect(health.status).toBe('up');
    });

    it('supports a MySQL2 callback client through its promise wrapper', async () => {
        const promiseQuery = vi.fn().mockResolvedValue([
            [{ result: 1 }],
            [],
        ]);

        const promise = vi.fn().mockReturnValue({
            query: promiseQuery,
        });

        const client = {
            promise,
        };

        const health = await new MysqlMonitor('mysql', client).check();

        expect(promise).toHaveBeenCalledOnce();
        expect(promiseQuery).toHaveBeenCalledWith('SELECT 1');
        expect(health.status).toBe('up');
    });

    it('reports down when the query rejects', async () => {
        const client = {
            query: vi.fn().mockRejectedValue(new Error('MySQL unavailable')),
        };

        const health = await new MysqlMonitor('mysql', client).check();

        expect(health.status).toBe('down');
    });

    it('reports down when the client is missing', async () => {
        const health = await new MysqlMonitor('mysql', null).check();

        expect(health.status).toBe('down');
    });

    it('reports down when query is unavailable', async () => {
        const health = await new MysqlMonitor('mysql', {}).check();

        expect(health.status).toBe('down');
    });

    it('rejects callback-style query results without a promise wrapper', async () => {
        const client = {
            query: vi.fn().mockReturnValue({
                on: vi.fn(),
            }),
        };

        const health = await new MysqlMonitor('mysql', client).check();

        expect(health.status).toBe('down');
    });

    it('reports down when the promise wrapper is invalid', async () => {
        const client = {
            promise: vi.fn().mockReturnValue({}),
        };

        const health = await new MysqlMonitor('mysql', client).check();

        expect(health.status).toBe('down');
    });

    it('does not query when the signal is already aborted', async () => {
        const client = {
            query: vi.fn().mockResolvedValue([[], []]),
        };

        const controller = new AbortController();
        controller.abort();

        const context: MonitorContext = {
            signal: controller.signal,
        };

        const health = await new MysqlMonitor('mysql', client).check(context);

        expect(client.query).not.toHaveBeenCalled();
        expect(health.status).toBe('down');
    });

    it('reports down when aborted during the query', async () => {
        const controller = new AbortController();

        const client = {
            query: vi.fn().mockImplementation(async () => {
                controller.abort();
                return [[], []];
            }),
        };

        const health = await new MysqlMonitor('mysql', client).check({
            signal: controller.signal,
        });

        expect(health.status).toBe('down');
    });

    it('reports down when query throws synchronously', async () => {
        const client = {
            query: vi.fn(() => {
                throw new Error('Synchronous failure');
            }),
        };

        const health = await new MysqlMonitor('mysql', client).check();

        expect(health.status).toBe('down');
    });
});
