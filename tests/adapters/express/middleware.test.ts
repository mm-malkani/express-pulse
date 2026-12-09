import { describe, expect, it, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import { expressPulse } from '../../../src/adapters/express/middleware.js';

function createResponse() {
    return {
        status: vi.fn().mockReturnThis(),
        json: vi.fn().mockReturnThis(),
    } as unknown as Response;
}

describe('expressPulse middleware', () => {
    it('calls next() for requests to other endpoints', async () => {
        const middleware = expressPulse();
        const req = { path: '/other', method: 'GET' } as Request;
        const res = createResponse();
        const next = vi.fn() as NextFunction;

        await middleware(req, res, next);

        expect(next).toHaveBeenCalledOnce();
        expect(res.json).not.toHaveBeenCalled();
    });

    it('does not intercept non-GET requests', async () => {
        const middleware = expressPulse();
        const req = { path: '/health', method: 'POST' } as Request;
        const res = createResponse();
        const next = vi.fn() as NextFunction;

        await middleware(req, res, next);

        expect(next).toHaveBeenCalledOnce();
        expect(res.json).not.toHaveBeenCalled();
    });

    it('supports a custom health endpoint', async () => {
        const middleware = expressPulse({ endpoint: '/healthz' });
        const req = { path: '/healthz', method: 'GET' } as Request;
        const res = createResponse();
        const next = vi.fn() as NextFunction;

        await middleware(req, res, next);

        expect(res.status).toHaveBeenCalledWith(503);
        expect(next).not.toHaveBeenCalled();
    });

    it('returns HTTP 200 when all services are healthy', async () => {
        const monitor = {
            check: vi.fn().mockResolvedValue({
                name: 'database',
                status: 'up',
                latency: 10,
            }),
        };

        const middleware = expressPulse({ monitors: [monitor] });
        const req = { path: '/health', method: 'GET' } as Request;
        const res = createResponse();
        const next = vi.fn() as NextFunction;

        await middleware(req, res, next);

        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({
                status: 'ok',
                services: [
                    expect.objectContaining({
                        name: 'database',
                        status: 'up',
                    }),
                ],
            }),
        );
    });

    it('returns HTTP 503 when a monitor fails', async () => {
        const monitor = {
            check: vi.fn().mockRejectedValue(
                new Error('Database unavailable'),
            ),
        };

        const middleware = expressPulse({ monitors: [monitor] });
        const req = { path: '/health', method: 'GET' } as Request;
        const res = createResponse();
        const next = vi.fn() as NextFunction;

        await middleware(req, res, next);

        expect(res.status).toHaveBeenCalledWith(503);
        expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({
                status: 'error',
            }),
        );
    });

    it('forwards configuration errors to Express error handling', async () => {
        const middleware = expressPulse({ timeoutMs: 0 });
        const req = { path: '/health', method: 'GET' } as Request;
        const res = createResponse();
        const next = vi.fn() as NextFunction;

        await middleware(req, res, next);

        expect(next).toHaveBeenCalledOnce();
        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({
                message: expect.stringContaining('timeoutMs'),
            }),
        );
        expect(res.json).not.toHaveBeenCalled();
    });

    it('forwards invalid concurrency errors to Express error handling', async () => {
        const middleware = expressPulse({ concurrency: 0 });
        const req = { path: '/health', method: 'GET' } as Request;
        const res = createResponse();
        const next = vi.fn() as NextFunction;

        await middleware(req, res, next);

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({
                message: expect.stringContaining('concurrency'),
            }),
        );
        expect(res.json).not.toHaveBeenCalled();
    });

    it('returns HTTP 503 when no monitors are configured', async () => {
        const middleware = expressPulse();
        const req = { path: '/health', method: 'GET' } as Request;
        const res = createResponse();
        const next = vi.fn() as NextFunction;

        await middleware(req, res, next);

        expect(res.status).toHaveBeenCalledWith(503);
        expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({
                status: 'error',
                services: [],
            }),
        );
    });
});
