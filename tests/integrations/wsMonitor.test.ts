
import { createServer } from 'node:net';
import { EventEmitter } from 'node:events';
import {
    afterAll,
    afterEach,
    beforeAll,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import WebSocket, { WebSocketServer } from 'ws';
import { runHealthChecks } from '../../src/core/engine/healthEngine.js';
import {
    WsMonitor,
    type WebSocketConstructor,
} from '../../src/integrations/WsMonitor.js';

describe('WsMonitor', () => {
    let server: WebSocketServer;
    let url: string;
    let port: number;

    beforeAll(async () => {
        server = new WebSocketServer({
            host: '127.0.0.1',
            port: 0,
        });

        await new Promise<void>((resolve, reject) => {
            server.once('listening', resolve);
            server.once('error', reject);
        });

        const address = server.address();

        if (!address || typeof address === 'string') {
            throw new Error('Unable to determine WebSocket server address');
        }

        port = address.port;
        url = `ws://127.0.0.1:${port}`;
    });

    afterAll(async () => {
        for (const client of server.clients) {
            client.terminate();
        }

        await new Promise<void>((resolve, reject) => {
            server.close((error) => {
                if (error) reject(error);
                else resolve();
            });
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('reports up when the connection opens', async () => {
        const monitor = new WsMonitor('websocket', url);

        const result = await monitor.check();

        expect(result.name).toBe('websocket');
        expect(result.status).toBe('up');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('closes the temporary connection after a successful check', async () => {
        let connectedClientCount = 0;

        server.once('connection', (socket) => {
            connectedClientCount++;

            socket.once('close', () => {
                connectedClientCount--;
            });
        });

        const monitor = new WsMonitor('websocket', url);

        const result = await monitor.check();

        expect(result.status).toBe('up');

        await new Promise<void>((resolve) => {
            const checkClosed = () => {
                if (connectedClientCount === 0) {
                    resolve();
                } else {
                    setTimeout(checkClosed, 10);
                }
            };

            checkClosed();
        });

        expect(connectedClientCount).toBe(0);
    });

    it('reports down when the connection is aborted', async () => {
        const controller = new AbortController();
        const monitor = new WsMonitor('websocket', url);

        const resultPromise = monitor.check({
            signal: controller.signal,
        });

        controller.abort();

        const result = await resultPromise;

        expect(result.name).toBe('websocket');
        expect(result.status).toBe('down');
    });

    it('reports down when aborted during connection establishment', async () => {
        const controller = new AbortController();
        const monitor = new WsMonitor('websocket', url);

        const resultPromise = monitor.check({
            signal: controller.signal,
        });

        controller.abort();

        const result = await resultPromise;

        expect(result.status).toBe('down');
    });

    it('reports down when the server is unavailable', async () => {
        const temporaryServer = createServer();

        await new Promise<void>((resolve, reject) => {
            temporaryServer.once('error', reject);
            temporaryServer.listen(0, '127.0.0.1', resolve);
        });

        const address = temporaryServer.address();

        if (!address || typeof address === 'string') {
            throw new Error('Unable to determine temporary server port');
        }

        const unavailablePort = address.port;

        await new Promise<void>((resolve, reject) => {
            temporaryServer.close((error) => {
                if (error) reject(error);
                else resolve();
            });
        });

        const monitor = new WsMonitor(
            'websocket',
            `ws://127.0.0.1:${unavailablePort}`,
        );

        const result = await monitor.check();

        expect(result.name).toBe('websocket');
        expect(result.status).toBe('down');
    });

    it('reports down when the signal is already aborted', async () => {
        const controller = new AbortController();
        controller.abort();

        const monitor = new WsMonitor('websocket', url);

        const result = await monitor.check({
            signal: controller.signal,
        });

        expect(result.status).toBe('down');
    });

    it('reports down when the URL is invalid', async () => {
        const monitor = new WsMonitor('websocket', 'not-a-valid-url');

        const result = await monitor.check();

        expect(result.name).toBe('websocket');
        expect(result.status).toBe('down');
    });

    it('supports an injected ws implementation', async () => {
        const monitor = new WsMonitor('websocket', url, {
            WebSocketImpl: WebSocket as unknown as WebSocketConstructor,
        });

        const result = await monitor.check();

        expect(result.name).toBe('websocket');
        expect(result.status).toBe('up');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('reports down when native WebSocket is unavailable', async () => {
        vi.stubGlobal('WebSocket', undefined);

        const monitor = new WsMonitor('websocket', url);
        const result = await monitor.check();

        expect(result.name).toBe('websocket');
        expect(result.status).toBe('down');
    });

    it('reports down when the WebSocket constructor throws', async () => {
        class ThrowingWebSocket {
            constructor() {
                throw new Error('Constructor failure');
            }
        }

        const monitor = new WsMonitor('websocket', url, {
            WebSocketImpl: ThrowingWebSocket as unknown as WebSocketConstructor,
        });

        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('removes EventTarget listeners and closes on open without terminate', async () => {
        const target = new EventTarget();
        const addSpy = vi.spyOn(target, 'addEventListener');
        const removeSpy = vi.spyOn(target, 'removeEventListener');
        const close = vi.fn();

        class EventTargetWebSocket {
            readyState = 0;
            close = close;
            addEventListener = target.addEventListener.bind(target);
            removeEventListener = target.removeEventListener.bind(target);
        }

        const monitor = new WsMonitor('websocket', url, {
            WebSocketImpl: EventTargetWebSocket as unknown as WebSocketConstructor,
        });

        const checkPromise = monitor.check();
        target.dispatchEvent(new Event('open'));
        const result = await checkPromise;

        expect(result.status).toBe('up');
        expect(close).toHaveBeenCalledOnce();
        expect(addSpy).toHaveBeenCalled();
        expect(removeSpy).toHaveBeenCalledWith('open', expect.any(Function));
        expect(removeSpy).toHaveBeenCalledWith('error', expect.any(Function));
        expect(removeSpy).toHaveBeenCalledWith('close', expect.any(Function));
    });

    it('removes EventEmitter listeners and calls terminate on abort', async () => {
        const emitter = new EventEmitter();
        const close = vi.fn();
        const terminate = vi.fn();
        const removeListenerSpy = vi.spyOn(emitter, 'removeListener');

        class EmitterWebSocket {
            readyState = 0;
            close = close;
            terminate = terminate;
            once = emitter.once.bind(emitter);
            removeListener = emitter.removeListener.bind(emitter);
        }

        const controller = new AbortController();
        const monitor = new WsMonitor('websocket', url, {
            WebSocketImpl: EmitterWebSocket as unknown as WebSocketConstructor,
        });

        const checkPromise = monitor.check({ signal: controller.signal });
        controller.abort();
        const result = await checkPromise;

        expect(result.status).toBe('down');
        expect(terminate).toHaveBeenCalledOnce();
        expect(close).not.toHaveBeenCalled();
        expect(removeListenerSpy).toHaveBeenCalledWith('open', expect.any(Function));
        expect(removeListenerSpy).toHaveBeenCalledWith('error', expect.any(Function));
        expect(removeListenerSpy).toHaveBeenCalledWith('close', expect.any(Function));
    });

    it('cleans up socket on engine timeout', async () => {
        const target = new EventTarget();
        const close = vi.fn();

        class HangingWebSocket {
            readyState = 0;
            close = close;
            addEventListener = target.addEventListener.bind(target);
            removeEventListener = target.removeEventListener.bind(target);
        }

        const monitor = new WsMonitor('websocket', url, {
            WebSocketImpl: HangingWebSocket as unknown as WebSocketConstructor,
        });

        const report = await runHealthChecks([monitor], { timeoutMs: 25 });

        expect(report.status).toBe('error');
        expect(report.services[0]?.status).toBe('down');
        expect(close).toHaveBeenCalledOnce();
    });
});
