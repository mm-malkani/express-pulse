
import { describe, it, expect, vi } from 'vitest';
import { RabbitMqMonitor } from '../../../src/monitors/messaging/RabbitMqMonitor.js';

describe('RabbitMqMonitor', () => {
    it('reports up when a channel is successfully created and closed', async () => {
        const channel = {
            close: vi.fn().mockResolvedValue(undefined),
        };

        const client = {
            createChannel: vi.fn().mockResolvedValue(channel),
        };

        const monitor = new RabbitMqMonitor('rabbitmq', client);
        const result = await monitor.check();

        expect(client.createChannel).toHaveBeenCalledOnce();
        expect(channel.close).toHaveBeenCalledOnce();
        expect(result.name).toBe('rabbitmq');
        expect(result.status).toBe('up');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('reports down when channel creation fails', async () => {
        const client = {
            createChannel: vi.fn().mockRejectedValue(new Error('Connection failed')),
        };

        const monitor = new RabbitMqMonitor('rabbitmq', client);
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports down when channel closing fails', async () => {
        const channel = {
            close: vi.fn().mockRejectedValue(new Error('Close failed')),
        };

        const client = {
            createChannel: vi.fn().mockResolvedValue(channel),
        };

        const monitor = new RabbitMqMonitor('rabbitmq', client);
        const result = await monitor.check();

        expect(result.status).toBe('down');
        expect(channel.close).toHaveBeenCalledOnce();
    });

    it('reports down for an invalid client', async () => {
        const monitor = new RabbitMqMonitor('rabbitmq', null);
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports down when the client does not expose createChannel', async () => {
        const monitor = new RabbitMqMonitor('rabbitmq', {});
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('does not create a channel when the signal is already aborted', async () => {
        const client = {
            createChannel: vi.fn(),
        };

        const controller = new AbortController();
        controller.abort();

        const monitor = new RabbitMqMonitor('rabbitmq', client);
        const result = await monitor.check({ signal: controller.signal });

        expect(client.createChannel).not.toHaveBeenCalled();
        expect(result.status).toBe('down');
    });

    it('closes the created channel and reports down if aborted during channel creation', async () => {
        let resolveChannel!: (channel: {
            close: () => Promise<void>;
        }) => void;

        const channelPromise = new Promise<{
            close: () => Promise<void>;
        }>((resolve) => {
            resolveChannel = resolve;
        });

        const channel = {
            close: vi.fn().mockResolvedValue(undefined),
        };

        const client = {
            createChannel: vi.fn().mockReturnValue(channelPromise),
        };

        const controller = new AbortController();
        const monitor = new RabbitMqMonitor('rabbitmq', client);

        const checkPromise = monitor.check({ signal: controller.signal });

        controller.abort();
        resolveChannel(channel);

        const result = await checkPromise;

        expect(channel.close).toHaveBeenCalledOnce();
        expect(result.status).toBe('down');
    });

    it('reports down when createChannel throws synchronously', async () => {
        const client = {
            createChannel: vi.fn(() => {
                throw new Error('Unexpected error');
            }),
        };

        const monitor = new RabbitMqMonitor('rabbitmq', client);
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });
});
