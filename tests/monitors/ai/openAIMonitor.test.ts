
import { afterEach, describe, it, expect, vi } from 'vitest';
import { OpenAIMonitor } from '../../../src/monitors/ai/OpenAIMonitor.js';

describe('OpenAIMonitor', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('reports up when the OpenAI API responds successfully', async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            new Response(null, { status: 200 }),
        );

        vi.stubGlobal('fetch', fetchMock);

        const monitor = new OpenAIMonitor('openai', 'test-api-key');
        const result = await monitor.check();

        expect(fetchMock).toHaveBeenCalledWith(
            'https://api.openai.com/v1/models',
            {
                method: 'GET',
                headers: { Authorization: 'Bearer test-api-key' },
            },
        );
        expect(result.name).toBe('openai');
        expect(result.status).toBe('up');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('reports down when the API returns an error', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(new Response(null, { status: 401 })),
        );

        const monitor = new OpenAIMonitor('openai', 'invalid-key');
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports down when the network request fails', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockRejectedValue(new Error('Network error')),
        );

        const monitor = new OpenAIMonitor('openai', 'test-api-key');
        const result = await monitor.check();

        expect(result.status).toBe('down');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('reports down when the API key is empty', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        const monitor = new OpenAIMonitor('openai', '');
        const result = await monitor.check();

        expect(fetchMock).not.toHaveBeenCalled();
        expect(result.status).toBe('down');
    });

    it('does not make a request when the signal is already aborted', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        const controller = new AbortController();
        controller.abort();

        const monitor = new OpenAIMonitor('openai', 'test-api-key');
        const result = await monitor.check({ signal: controller.signal });

        expect(fetchMock).not.toHaveBeenCalled();
        expect(result.status).toBe('down');
    });

    it('passes the abort signal to fetch', async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            new Response(null, { status: 200 }),
        );

        vi.stubGlobal('fetch', fetchMock);

        const controller = new AbortController();
        const monitor = new OpenAIMonitor('openai', 'test-api-key');

        await monitor.check({ signal: controller.signal });

        expect(fetchMock).toHaveBeenCalledWith(
            'https://api.openai.com/v1/models',
            {
                method: 'GET',
                headers: { Authorization: 'Bearer test-api-key' },
                signal: controller.signal,
            },
        );
    });

    it('reports down when aborted during the request', async () => {
        let resolveFetch!: (response: Response) => void;

        const fetchPromise = new Promise<Response>((resolve) => {
            resolveFetch = resolve;
        });

        vi.stubGlobal('fetch', vi.fn().mockReturnValue(fetchPromise));

        const controller = new AbortController();
        const monitor = new OpenAIMonitor('openai', 'test-api-key');

        const checkPromise = monitor.check({ signal: controller.signal });

        controller.abort();
        resolveFetch(new Response(null, { status: 200 }));

        const result = await checkPromise;

        expect(result.status).toBe('down');
    });

    it('does not expose API keys or error details in its health result', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockRejectedValue(new Error('Request failed')),
        );

        const monitor = new OpenAIMonitor('openai', 'secret-api-key');
        const result = await monitor.check();

        expect(JSON.stringify(result)).not.toContain('secret-api-key');
        expect(result).not.toHaveProperty('error');
    });
});
