
import { afterEach, describe, it, expect, vi } from 'vitest';
import { ClaudeMonitor } from '../../../src/monitors/ai/ClaudeMonitor.js';

describe('ClaudeMonitor', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('reports up when Anthropic rejects the malformed body with 400', async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            new Response(null, { status: 400 }),
        );

        vi.stubGlobal('fetch', fetchMock);

        const monitor = new ClaudeMonitor('claude', 'test-api-key');
        const result = await monitor.check();

        expect(fetchMock).toHaveBeenCalledWith(
            'https://api.anthropic.com/v1/messages',
            expect.objectContaining({
                method: 'POST',
                headers: {
                    'x-api-key': 'test-api-key',
                    'anthropic-version': '2023-06-01',
                    'content-type': 'application/json',
                },
                body: '{}',
            }),
        );
        expect(result.name).toBe('claude');
        expect(result.status).toBe('up');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it.each([401, 403, 429, 500])(
        'reports down when Anthropic returns HTTP %i',
        async (status) => {
            vi.stubGlobal(
                'fetch',
                vi.fn().mockResolvedValue(new Response(null, { status })),
            );

            const monitor = new ClaudeMonitor('claude', 'test-api-key');
            const result = await monitor.check();

            expect(result.status).toBe('down');
        },
    );

    it('reports down when the network request fails', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockRejectedValue(new Error('Network error')),
        );

        const monitor = new ClaudeMonitor('claude', 'test-api-key');
        const result = await monitor.check();

        expect(result.status).toBe('down');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('does not make a request when the API key is empty', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        const monitor = new ClaudeMonitor('claude', '');
        const result = await monitor.check();

        expect(fetchMock).not.toHaveBeenCalled();
        expect(result.status).toBe('down');
    });

    it('does not make a request when the signal is already aborted', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        const controller = new AbortController();
        controller.abort();

        const monitor = new ClaudeMonitor('claude', 'test-api-key');
        const result = await monitor.check({ signal: controller.signal });

        expect(fetchMock).not.toHaveBeenCalled();
        expect(result.status).toBe('down');
    });

    it('passes the abort signal to fetch', async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            new Response(null, { status: 400 }),
        );

        vi.stubGlobal('fetch', fetchMock);

        const controller = new AbortController();
        const monitor = new ClaudeMonitor('claude', 'test-api-key');

        await monitor.check({ signal: controller.signal });

        expect(fetchMock).toHaveBeenCalledWith(
            'https://api.anthropic.com/v1/messages',
            expect.objectContaining({ signal: controller.signal }),
        );
    });

    it('reports down when aborted during the request', async () => {
        let resolveFetch!: (response: Response) => void;

        const fetchPromise = new Promise<Response>((resolve) => {
            resolveFetch = resolve;
        });

        vi.stubGlobal('fetch', vi.fn().mockReturnValue(fetchPromise));

        const controller = new AbortController();
        const monitor = new ClaudeMonitor('claude', 'test-api-key');

        const checkPromise = monitor.check({ signal: controller.signal });

        controller.abort();
        resolveFetch(new Response(null, { status: 400 }));

        const result = await checkPromise;

        expect(result.status).toBe('down');
    });

    it('reports down when the API key is null or undefined', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        const nullMonitor = new ClaudeMonitor(
            'claude',
            null as unknown as string,
        );
        const undefinedMonitor = new ClaudeMonitor(
            'claude',
            undefined as unknown as string,
        );

        expect((await nullMonitor.check()).status).toBe('down');
        expect((await undefinedMonitor.check()).status).toBe('down');
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
