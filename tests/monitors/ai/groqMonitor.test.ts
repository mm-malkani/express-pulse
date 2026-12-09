
import { afterEach, describe, it, expect, vi } from 'vitest';
import { GroqMonitor } from '../../../src/monitors/ai/GroqMonitor.js';

describe('GroqMonitor', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('reports up when the Groq API responds successfully', async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            new Response(null, { status: 200 }),
        );

        vi.stubGlobal('fetch', fetchMock);

        const monitor = new GroqMonitor('groq', 'test-api-key');
        const result = await monitor.check();

        expect(fetchMock).toHaveBeenCalledWith(
            'https://api.groq.com/openai/v1/models',
            {
                method: 'GET',
                headers: { Authorization: 'Bearer test-api-key' },
            },
        );
        expect(result.name).toBe('groq');
        expect(result.status).toBe('up');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it.each([401, 403, 429, 500])(
        'reports down when the API returns HTTP %i',
        async (status) => {
            vi.stubGlobal(
                'fetch',
                vi.fn().mockResolvedValue(new Response(null, { status })),
            );

            const monitor = new GroqMonitor('groq', 'test-api-key');
            const result = await monitor.check();

            expect(result.status).toBe('down');
        },
    );

    it('reports down when the network request fails', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockRejectedValue(new Error('Network error')),
        );

        const monitor = new GroqMonitor('groq', 'test-api-key');
        const result = await monitor.check();

        expect(result.status).toBe('down');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('does not make a request when the API key is empty', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        const monitor = new GroqMonitor('groq', '');
        const result = await monitor.check();

        expect(fetchMock).not.toHaveBeenCalled();
        expect(result.status).toBe('down');
    });

    it('does not make a request when the signal is already aborted', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        const controller = new AbortController();
        controller.abort();

        const monitor = new GroqMonitor('groq', 'test-api-key');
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
        const monitor = new GroqMonitor('groq', 'test-api-key');

        await monitor.check({ signal: controller.signal });

        expect(fetchMock).toHaveBeenCalledWith(
            'https://api.groq.com/openai/v1/models',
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
        const monitor = new GroqMonitor('groq', 'test-api-key');

        const checkPromise = monitor.check({ signal: controller.signal });

        controller.abort();
        resolveFetch(new Response(null, { status: 200 }));

        const result = await checkPromise;

        expect(result.status).toBe('down');
    });

    it('reports down when the API key is null or undefined', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        const nullMonitor = new GroqMonitor(
            'groq',
            null as unknown as string,
        );
        const undefinedMonitor = new GroqMonitor(
            'groq',
            undefined as unknown as string,
        );

        expect((await nullMonitor.check()).status).toBe('down');
        expect((await undefinedMonitor.check()).status).toBe('down');
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
