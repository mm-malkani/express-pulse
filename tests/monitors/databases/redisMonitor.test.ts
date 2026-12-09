
import { describe, expect, it, vi } from 'vitest';
import { RedisMonitor } from '../../../src/monitors/databases/RedisMonitor.js';
import { MonitorContext } from '../../../src/core/types/health.js';

describe('RedisMonitor', () => {
    it('reports up when Redis responds with PONG', async () => {
        const client = {
            ping: vi.fn().mockResolvedValue('PONG'),
        };

        const monitor = new RedisMonitor('redis', client);
        const health = await monitor.check();

        expect(client.ping).toHaveBeenCalledOnce();
        expect(health.name).toBe('redis');
        expect(health.status).toBe('up');
    });

    it('reports down when Redis returns an unexpected response', async () => {
        const client = {
            ping: vi.fn().mockResolvedValue('INVALID'),
        };

        const health = await new RedisMonitor('redis', client).check();

        expect(health.status).toBe('down');
    });

    it('reports down when ping rejects', async () => {
        const client = {
            ping: vi.fn().mockRejectedValue(new Error('Redis unavailable')),
        };

        const health = await new RedisMonitor('redis', client).check();

        expect(health.status).toBe('down');
    });

    it('reports down when the client is missing', async () => {
        const health = await new RedisMonitor('redis', null).check();

        expect(health.status).toBe('down');
    });

    it('reports down when ping is unavailable', async () => {
        const health = await new RedisMonitor('redis', {}).check();

        expect(health.status).toBe('down');
    });

    it('does not ping when node-redis is not ready', async () => {
        const client = {
            isReady: false,
            ping: vi.fn().mockResolvedValue('PONG'),
        };

        const health = await new RedisMonitor('redis', client).check();

        expect(client.ping).not.toHaveBeenCalled();
        expect(health.status).toBe('down');
    });

    it('does not ping when ioredis is not ready', async () => {
        const client = {
            status: 'connecting',
            ping: vi.fn().mockResolvedValue('PONG'),
        };

        const health = await new RedisMonitor('redis', client).check();

        expect(client.ping).not.toHaveBeenCalled();
        expect(health.status).toBe('down');
    });

    it('supports a ready ioredis client', async () => {
        const client = {
            status: 'ready',
            ping: vi.fn().mockResolvedValue('PONG'),
        };

        const health = await new RedisMonitor('redis', client).check();

        expect(client.ping).toHaveBeenCalledOnce();
        expect(health.status).toBe('up');
    });

    it('supports a ready node-redis client', async () => {
        const client = {
            isOpen: true,
            isReady: true,
            ping: vi.fn().mockResolvedValue('PONG'),
        };

        const health = await new RedisMonitor('redis', client).check();

        expect(client.ping).toHaveBeenCalledOnce();
        expect(health.status).toBe('up');
    });

    it('does not ping when the signal is already aborted', async () => {
        const client = {
            ping: vi.fn().mockResolvedValue('PONG'),
        };

        const controller = new AbortController();
        controller.abort();

        const context: MonitorContext = {
            signal: controller.signal,
        };

        const health = await new RedisMonitor('redis', client).check(context);

        expect(client.ping).not.toHaveBeenCalled();
        expect(health.status).toBe('down');
    });

    it('reports down when aborted during ping', async () => {
        const controller = new AbortController();

        const client = {
            ping: vi.fn().mockImplementation(async () => {
                controller.abort();
                return 'PONG';
            }),
        };

        const health = await new RedisMonitor('redis', client).check({
            signal: controller.signal,
        });

        expect(health.status).toBe('down');
    });

    it('reports down when ping throws synchronously', async () => {
        const client = {
            ping: vi.fn(() => {
                throw new Error('Synchronous failure');
            }),
        };

        const health = await new RedisMonitor('redis', client).check();

        expect(health.status).toBe('down');
    });
});
