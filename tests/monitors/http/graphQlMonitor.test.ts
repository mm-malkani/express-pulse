
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import { GraphQlMonitor } from '../../../src/monitors/http/GraphQlMonitor.js';

describe('GraphQlMonitor', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn());
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('reports up when the GraphQL query succeeds', async () => {
        vi.mocked(fetch).mockResolvedValue(
            new Response(
                JSON.stringify({
                    data: { __typename: 'Query' },
                }),
                { status: 200 },
            ),
        );

        const monitor = new GraphQlMonitor(
            'graphql',
            'https://example.com/graphql',
        );

        const result = await monitor.check();

        expect(result.name).toBe('graphql');
        expect(result.status).toBe('up');
    });

    it('reports down for unsuccessful HTTP responses', async () => {
        vi.mocked(fetch).mockResolvedValue(
            new Response('Service unavailable', { status: 503 }),
        );

        const monitor = new GraphQlMonitor(
            'graphql',
            'https://example.com/graphql',
        );

        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('cancels the response body for unsuccessful HTTP responses', async () => {
        const response = new Response('Service unavailable', {
            status: 503,
        });

        const cancel = vi.spyOn(response.body!, 'cancel');

        vi.mocked(fetch).mockResolvedValue(response);

        const monitor = new GraphQlMonitor(
            'graphql',
            'https://example.com/graphql',
        );

        await monitor.check();

        expect(cancel).toHaveBeenCalled();
    });

    it('reports down when GraphQL returns errors', async () => {
        vi.mocked(fetch).mockResolvedValue(
            new Response(
                JSON.stringify({
                    data: null,
                    errors: [{ message: 'Resolver failed' }],
                }),
                { status: 200 },
            ),
        );

        const monitor = new GraphQlMonitor(
            'graphql',
            'https://example.com/graphql',
        );

        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports down when GraphQL returns partial data with errors', async () => {
        vi.mocked(fetch).mockResolvedValue(
            new Response(
                JSON.stringify({
                    data: { users: [] },
                    errors: [{ message: 'Another resolver failed' }],
                }),
                { status: 200 },
            ),
        );

        const monitor = new GraphQlMonitor(
            'graphql',
            'https://example.com/graphql',
        );

        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports down when the response contains malformed JSON', async () => {
        vi.mocked(fetch).mockResolvedValue(
            new Response('not valid JSON', { status: 200 }),
        );

        const monitor = new GraphQlMonitor(
            'graphql',
            'https://example.com/graphql',
        );

        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports down when the response has an invalid structure', async () => {
        vi.mocked(fetch).mockResolvedValue(
            new Response(
                JSON.stringify({ unexpected: 'payload' }),
                { status: 200 },
            ),
        );

        const monitor = new GraphQlMonitor(
            'graphql',
            'https://example.com/graphql',
        );

        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports down when the request fails', async () => {
        vi.mocked(fetch).mockRejectedValue(
            new Error('Network failure'),
        );

        const monitor = new GraphQlMonitor(
            'graphql',
            'https://example.com/graphql',
        );

        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('sends the configured query and abort signal', async () => {
        vi.mocked(fetch).mockResolvedValue(
            new Response(
                JSON.stringify({ data: { users: [] } }),
                { status: 200 },
            ),
        );

        const query = '{ users { id } }';
        const controller = new AbortController();

        const monitor = new GraphQlMonitor(
            'graphql',
            'https://example.com/graphql',
            query,
        );

        await monitor.check({ signal: controller.signal });

        expect(fetch).toHaveBeenCalledWith(
            'https://example.com/graphql',
            expect.objectContaining({
                method: 'POST',
                body: JSON.stringify({ query }),
                signal: controller.signal,
            }),
        );
    });

    it('reports down when the request is aborted', async () => {
        vi.mocked(fetch).mockImplementation(
            (_input, init) =>
                new Promise<Response>((_resolve, reject) => {
                    init?.signal?.addEventListener(
                        'abort',
                        () => {
                            reject(new DOMException('Aborted', 'AbortError'));
                        },
                        { once: true },
                    );
                }),
        );

        const controller = new AbortController();

        const monitor = new GraphQlMonitor(
            'graphql',
            'https://example.com/graphql',
        );

        const resultPromise = monitor.check({
            signal: controller.signal,
        });

        controller.abort();

        const result = await resultPromise;

        expect(result.status).toBe('down');
    });

    it('cancels the response body when aborted after receiving the response', async () => {
        const response = new Response(
            JSON.stringify({ data: { __typename: 'Query' } }),
            { status: 200 },
        );

        const cancel = vi
            .spyOn(response.body!, 'cancel')
            .mockResolvedValue(undefined);

        const controller = new AbortController();

        vi.mocked(fetch).mockImplementation(async () => {
            controller.abort();
            return response;
        });

        const monitor = new GraphQlMonitor(
            'graphql',
            'https://example.com/graphql',
        );

        const result = await monitor.check({
            signal: controller.signal,
        });

        expect(result.status).toBe('down');
        expect(cancel).toHaveBeenCalled();
    });

    it('does not make a request when the signal is already aborted', async () => {
        const controller = new AbortController();
        controller.abort();

        const monitor = new GraphQlMonitor(
            'graphql',
            'https://example.com/graphql',
        );

        const result = await monitor.check({
            signal: controller.signal,
        });

        expect(result.status).toBe('down');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('reports up when GraphQL returns an empty errors array', async () => {
        vi.mocked(fetch).mockResolvedValue(
            new Response(
                JSON.stringify({
                    data: { __typename: 'Query' },
                    errors: [],
                }),
                { status: 200 },
            ),
        );

        const monitor = new GraphQlMonitor(
            'graphql',
            'https://example.com/graphql',
        );

        const result = await monitor.check();

        expect(result.status).toBe('up');
    });

    it('reports up when GraphQL errors property is undefined', async () => {
        vi.mocked(fetch).mockResolvedValue(
            new Response('{"data":{"__typename":"Query"}}', { status: 200 }),
        );
        const originalJson = Response.prototype.json;
        vi.spyOn(Response.prototype, 'json').mockResolvedValueOnce({
            data: { __typename: 'Query' },
            errors: undefined,
        });

        const monitor = new GraphQlMonitor(
            'graphql',
            'https://example.com/graphql',
        );

        const result = await monitor.check();
        vi.mocked(Response.prototype.json).mockImplementation(originalJson);

        expect(result.status).toBe('up');
    });
});
