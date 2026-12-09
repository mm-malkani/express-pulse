
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import { HttpMonitor } from '../../../src/monitors/http/HttpMonitor.js';

describe('HttpMonitor', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn());
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('reports healthy when the endpoint responds successfully', async () => {
        vi.mocked(fetch).mockResolvedValue(
            new Response(null, { status: 200 }),
        );

        const monitor = new HttpMonitor('api', 'https://example.com');
        const result = await monitor.check();

        expect(result.name).toBe('api');
        expect(result.status).toBe('up');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('reports down for unsuccessful HTTP responses', async () => {
        vi.mocked(fetch).mockResolvedValue(
            new Response(null, { status: 503 }),
        );

        const monitor = new HttpMonitor('api', 'https://example.com');
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports down when the request fails', async () => {
        vi.mocked(fetch).mockRejectedValue(
            new Error('Network failure'),
        );

        const monitor = new HttpMonitor('api', 'https://example.com');
        const result = await monitor.check();

        expect(result.name).toBe('api');
        expect(result.status).toBe('down');
    });

    it('passes the abort signal to fetch', async () => {
        vi.mocked(fetch).mockResolvedValue(
            new Response(null, { status: 200 }),
        );

        const controller = new AbortController();
        const monitor = new HttpMonitor('api', 'https://example.com');

        await monitor.check({ signal: controller.signal });

        expect(fetch).toHaveBeenCalledWith(
            'https://example.com',
            expect.objectContaining({
                signal: controller.signal,
            }),
        );
    });

    it('cancels an unused response body', async () => {
        const response = new Response('response payload', {
            status: 200,
        });

        const cancel = vi.spyOn(response.body!, 'cancel');

        vi.mocked(fetch).mockResolvedValue(response);

        const monitor = new HttpMonitor('api', 'https://example.com');
        const result = await monitor.check();

        expect(result.status).toBe('up');
        expect(cancel).toHaveBeenCalled();
    });

    it('reports down when the request is aborted', async () => {
        vi.mocked(fetch).mockImplementation(
            (_input, init) =>
                new Promise<Response>((_resolve, reject) => {
                    init?.signal?.addEventListener(
                        'abort',
                        () => reject(new DOMException('Aborted', 'AbortError')),
                        { once: true },
                    );
                }),
        );

        const controller = new AbortController();
        const monitor = new HttpMonitor('api', 'https://example.com');

        const resultPromise = monitor.check({
            signal: controller.signal,
        });

        controller.abort();

        const result = await resultPromise;

        expect(result.status).toBe('down');
    });

    it('does not make a request when the signal is already aborted', async () => {
        const controller = new AbortController();
        controller.abort();

        const monitor = new HttpMonitor('api', 'https://example.com');

        const result = await monitor.check({
            signal: controller.signal,
        });

        expect(result.status).toBe('down');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('reports up when a redirect reaches a successful endpoint', async () => {
        vi.mocked(fetch).mockResolvedValue(
            new Response(null, {
                status: 200,
                headers: {
                    'Content-Type': 'text/plain',
                },
            }),
        );

        const monitor = new HttpMonitor(
            'api',
            'https://example.com/redirect',
        );

        const result = await monitor.check();

        expect(result.status).toBe('up');
    });

    it('remains healthy when response body cancellation fails', async () => {
        const response = new Response('response payload', {
            status: 200,
        });

        vi.spyOn(response.body!, 'cancel').mockRejectedValue(
            new Error('Body cancellation failed'),
        );

        vi.mocked(fetch).mockResolvedValue(response);

        const monitor = new HttpMonitor('api', 'https://example.com');
        const result = await monitor.check();

        expect(result.status).toBe('up');
    });
});
