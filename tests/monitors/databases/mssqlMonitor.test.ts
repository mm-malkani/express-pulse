
import { describe, expect, it, vi } from 'vitest';
import { MssqlMonitor } from '../../../src/monitors/databases/MssqlMonitor.js';
import { MonitorContext } from '../../../src/core/types/health.js';

describe('MssqlMonitor', () => {
    it('supports the node-mssql ConnectionPool request API', async () => {
        const query = vi.fn().mockResolvedValue({
            recordset: [{ result: 1 }],
        });

        const request = vi.fn().mockReturnValue({ query });
        const client = { request };

        const health = await new MssqlMonitor('mssql', client).check();

        expect(request).toHaveBeenCalledOnce();
        expect(query).toHaveBeenCalledWith('SELECT 1');
        expect(health.status).toBe('up');
    });

    it('supports a direct Promise-based query client', async () => {
        const client = {
            query: vi.fn().mockResolvedValue({
                recordset: [{ result: 1 }],
            }),
        };

        const health = await new MssqlMonitor('mssql', client).check();

        expect(client.query).toHaveBeenCalledWith('SELECT 1');
        expect(health.status).toBe('up');
    });

    it('reports down when the request query rejects', async () => {
        const query = vi.fn().mockRejectedValue(
            new Error('MSSQL unavailable'),
        );

        const client = {
            request: vi.fn().mockReturnValue({ query }),
        };

        const health = await new MssqlMonitor('mssql', client).check();

        expect(health.status).toBe('down');
    });

    it('reports down when the client is missing', async () => {
        const health = await new MssqlMonitor('mssql', null).check();

        expect(health.status).toBe('down');
    });

    it('reports down when neither request nor query is available', async () => {
        const health = await new MssqlMonitor('mssql', {}).check();

        expect(health.status).toBe('down');
    });

    it('reports down when request does not return a query interface', async () => {
        const client = {
            request: vi.fn().mockReturnValue({}),
        };

        const health = await new MssqlMonitor('mssql', client).check();

        expect(health.status).toBe('down');
    });

    it('does not execute a query when the signal is already aborted', async () => {
        const query = vi.fn().mockResolvedValue({});
        const request = vi.fn().mockReturnValue({ query });
        const controller = new AbortController();
        controller.abort();

        const context: MonitorContext = {
            signal: controller.signal,
        };

        const health = await new MssqlMonitor(
            'mssql',
            { request },
        ).check(context);

        expect(request).not.toHaveBeenCalled();
        expect(query).not.toHaveBeenCalled();
        expect(health.status).toBe('down');
    });

    it('reports down when aborted during the query', async () => {
        const controller = new AbortController();

        const query = vi.fn().mockImplementation(async () => {
            controller.abort();
            return {};
        });

        const client = {
            request: vi.fn().mockReturnValue({ query }),
        };

        const health = await new MssqlMonitor('mssql', client).check({
            signal: controller.signal,
        });

        expect(health.status).toBe('down');
    });

    it('reports down when request creation throws synchronously', async () => {
        const client = {
            request: vi.fn(() => {
                throw new Error('Request creation failed');
            }),
        };

        const health = await new MssqlMonitor('mssql', client).check();

        expect(health.status).toBe('down');
    });

    it('reports down when a direct query returns a non-promise result', async () => {
        const client = {
            query: vi.fn().mockReturnValue({}),
        };

        const health = await new MssqlMonitor('mssql', client).check();

        expect(health.status).toBe('down');
    });
});
