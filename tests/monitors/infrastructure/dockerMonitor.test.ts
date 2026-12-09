
import { EventEmitter } from 'node:events';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import { DockerMonitor } from '../../../src/monitors/infrastructure/DockerMonitor.js';

const mocks = vi.hoisted(() => ({
    request: vi.fn(),
}));

vi.mock('node:http', () => ({
    request: mocks.request,
}));

function createRequest() {
    const request = new EventEmitter() as EventEmitter & {
        end: () => void;
        destroy: () => void;
    };

    request.end = vi.fn();
    request.destroy = vi.fn();

    return request;
}

function createResponse(statusCode = 200) {
    const response = new EventEmitter() as EventEmitter & {
        statusCode: number;
        resume: () => void;
    };

    response.statusCode = statusCode;
    response.resume = vi.fn();

    return response;
}

describe('DockerMonitor', () => {
    beforeEach(() => {
        mocks.request.mockReset();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('reports up when Docker responds with 200', async () => {
        const request = createRequest();
        const response = createResponse();

        request.end = () => {
            const callback = mocks.request.mock.calls[0][1];
            callback(response);
            response.emit('end');
        };

        mocks.request.mockReturnValue(request);

        const monitor = new DockerMonitor('docker', '/tmp/docker.sock');
        const result = await monitor.check();

        expect(result.name).toBe('docker');
        expect(result.status).toBe('up');
        expect(response.resume).toHaveBeenCalled();
    });

    it('reports down when Docker returns a non-200 response', async () => {
        const request = createRequest();
        const response = createResponse(500);

        request.end = () => {
            const callback = mocks.request.mock.calls[0][1];
            callback(response);
            response.emit('end');
        };

        mocks.request.mockReturnValue(request);

        const result = await new DockerMonitor('docker').check();

        expect(result.status).toBe('down');
    });

    it('reports down when the request fails', async () => {
        const request = createRequest();

        request.end = () => {
            request.emit('error', new Error('Docker unavailable'));
        };

        mocks.request.mockReturnValue(request);

        const result = await new DockerMonitor('docker').check();

        expect(result.status).toBe('down');
    });

    it('reports down when the response is interrupted', async () => {
        const request = createRequest();
        const response = createResponse();

        request.end = () => {
            const callback = mocks.request.mock.calls[0][1];
            callback(response);
            response.emit('aborted');
        };

        mocks.request.mockReturnValue(request);

        const result = await new DockerMonitor('docker').check();

        expect(result.status).toBe('down');
    });

    it('reports down when the response emits an error', async () => {
        const request = createRequest();
        const response = createResponse();

        request.end = () => {
            const callback = mocks.request.mock.calls[0][1];
            callback(response);
            response.emit('error', new Error('Response failure'));
        };

        mocks.request.mockReturnValue(request);

        const result = await new DockerMonitor('docker').check();

        expect(result.status).toBe('down');
    });

    it('reports down when the response closes before completing', async () => {
        const request = createRequest();
        const response = createResponse();

        request.end = () => {
            const callback = mocks.request.mock.calls[0][1];
            callback(response);
            response.emit('close');
        };

        mocks.request.mockReturnValue(request);

        const result = await new DockerMonitor('docker').check();

        expect(result.status).toBe('down');
    });

    it('reports down when the request is aborted', async () => {
        const request = createRequest();
        mocks.request.mockReturnValue(request);

        const controller = new AbortController();

        const resultPromise = new DockerMonitor('docker').check({
            signal: controller.signal,
        });

        controller.abort();

        const result = await resultPromise;

        expect(result.status).toBe('down');
        expect(request.destroy).toHaveBeenCalled();
    });

    it('reports down when the signal is already aborted', async () => {
        const controller = new AbortController();
        controller.abort();

        const result = await new DockerMonitor('docker').check({
            signal: controller.signal,
        });

        expect(result.status).toBe('down');
        expect(mocks.request).not.toHaveBeenCalled();
    });

    it('reports down when creating the request throws', async () => {
        mocks.request.mockImplementation(() => {
            throw new Error('Invalid socket configuration');
        });

        const result = await new DockerMonitor('docker').check();

        expect(result.status).toBe('down');
    });
});
