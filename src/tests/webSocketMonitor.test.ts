
import { createServer } from 'node:net';
import {
    afterAll,
    beforeAll,
    describe,
    expect,
    it,
} from 'vitest';
import { WebSocketServer } from 'ws';
import { WsMonitor } from '../monitors/WsMonitor';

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
});
