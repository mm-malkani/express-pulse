
import { afterEach, describe, it, expect, vi } from 'vitest';
import { S3Monitor } from '../../../src/monitors/cloud/S3Monitor.js';

describe('S3Monitor', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('reports up when the bucket responds successfully', async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            new Response(null, { status: 200 }),
        );

        vi.stubGlobal('fetch', fetchMock);

        const monitor = new S3Monitor(
            's3',
            'https://example-bucket.s3.amazonaws.com',
        );

        const result = await monitor.check();

        expect(fetchMock).toHaveBeenCalledWith(
            'https://example-bucket.s3.amazonaws.com',
            { method: 'HEAD' },
        );
        expect(result.name).toBe('s3');
        expect(result.status).toBe('up');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('reports down when the bucket returns 403 Forbidden', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(new Response(null, { status: 403 })),
        );

        const monitor = new S3Monitor('s3', 'https://example.com/bucket');
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports down when the bucket returns 404 Not Found', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(new Response(null, { status: 404 })),
        );

        const monitor = new S3Monitor('s3', 'https://example.com/bucket');
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports down when the bucket returns a server error', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(new Response(null, { status: 500 })),
        );

        const monitor = new S3Monitor('s3', 'https://example.com/bucket');
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports down when the request fails', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockRejectedValue(new Error('Network error')),
        );

        const monitor = new S3Monitor('s3', 'https://example.com/bucket');
        const result = await monitor.check();

        expect(result.status).toBe('down');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('does not make a request when the signal is already aborted', async () => {
        const fetchMock = vi.fn();

        vi.stubGlobal('fetch', fetchMock);

        const controller = new AbortController();
        controller.abort();

        const monitor = new S3Monitor('s3', 'https://example.com/bucket');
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
        const monitor = new S3Monitor('s3', 'https://example.com/bucket');

        await monitor.check({ signal: controller.signal });

        expect(fetchMock).toHaveBeenCalledWith(
            'https://example.com/bucket',
            { method: 'HEAD', signal: controller.signal },
        );
    });

    it('reports down when aborted during the request', async () => {
        let resolveFetch!: (response: Response) => void;

        const fetchPromise = new Promise<Response>((resolve) => {
            resolveFetch = resolve;
        });

        vi.stubGlobal('fetch', vi.fn().mockReturnValue(fetchPromise));

        const controller = new AbortController();
        const monitor = new S3Monitor('s3', 'https://example.com/bucket');

        const checkPromise = monitor.check({ signal: controller.signal });

        controller.abort();
        resolveFetch(new Response(null, { status: 200 }));

        const result = await checkPromise;

        expect(result.status).toBe('down');
    });

    it('cancels the response body when present', async () => {
        const response = new Response('unexpected body', { status: 200 });
        const cancel = vi
            .spyOn(response.body!, 'cancel')
            .mockResolvedValue(undefined);

        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));

        const monitor = new S3Monitor('s3', 'https://example.com/bucket');
        const result = await monitor.check();

        expect(result.status).toBe('up');
        expect(cancel).toHaveBeenCalledOnce();
    });

    it('handles response body cancellation rejection without failing', async () => {
        const response = new Response('unexpected body', { status: 200 });
        vi.spyOn(response.body!, 'cancel').mockRejectedValue(
            new Error('Stream already closed'),
        );

        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));

        const monitor = new S3Monitor('s3', 'https://example.com/bucket');
        const result = await monitor.check();

        expect(result.status).toBe('up');
    });
});
