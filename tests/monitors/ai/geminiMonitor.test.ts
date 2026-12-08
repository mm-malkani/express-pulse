
import { afterEach, describe, it, expect, vi } from 'vitest';
import { GeminiMonitor } from '../../../src/monitors/ai/GeminiMonitor.js';

describe('GeminiMonitor', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('reports up when the Gemini API responds successfully', async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            new Response(null, { status: 200 }),
        );

        vi.stubGlobal('fetch', fetchMock);

        const monitor = new GeminiMonitor('gemini', 'test-api-key');
        const result = await monitor.check();

        expect(fetchMock).toHaveBeenCalledWith(
            'https://generativelanguage.googleapis.com/v1beta/models',
            {
                method: 'GET',
                headers: { 'x-goog-api-key': 'test-api-key' },
            },
        );
        expect(result.name).toBe('gemini');
        expect(result.status).toBe('up');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('reports down when the API returns an error', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(new Response(null, { status: 403 })),
        );

        const monitor = new GeminiMonitor('gemini', 'invalid-key');
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports down when the network request fails', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockRejectedValue(new Error('Network error')),
        );

        const monitor = new GeminiMonitor('gemini', 'test-api-key');
        const result = await monitor.check();

        expect(result.status).toBe('down');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('reports down when the API key is empty', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        const monitor = new GeminiMonitor('gemini', '');
        const result = await monitor.check();

        expect(fetchMock).not.toHaveBeenCalled();
        expect(result.status).toBe('down');
    });

    it('does not make a request when the signal is already aborted', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        const controller = new AbortController();
        controller.abort();

        const monitor = new GeminiMonitor('gemini', 'test-api-key');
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
        const monitor = new GeminiMonitor('gemini', 'test-api-key');

        await monitor.check({ signal: controller.signal });

        expect(fetchMock).toHaveBeenCalledWith(
            'https://generativelanguage.googleapis.com/v1beta/models',
            {
                method: 'GET',
                headers: { 'x-goog-api-key': 'test-api-key' },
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
        const monitor = new GeminiMonitor('gemini', 'test-api-key');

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

        const monitor = new GeminiMonitor('gemini', 'secret-api-key');
        const result = await monitor.check();

        expect(JSON.stringify(result)).not.toContain('secret-api-key');
        expect(result).not.toHaveProperty('error');
    });
});
