import type {
    MonitorContext,
    PulseMonitor,
    ServiceHealth,
} from '../core/types/health.js';

export interface WebSocketLike {
    readonly readyState: number;
    close(code?: number, reason?: string): void;
    terminate?: () => void;
    addEventListener?: (
        type: string,
        listener: (...args: any[]) => void,
    ) => void;
    removeEventListener?: (
        type: string,
        listener: (...args: any[]) => void,
    ) => void;
    once?: (event: string, listener: (...args: any[]) => void) => unknown;
    removeListener?: (
        event: string,
        listener: (...args: any[]) => void,
    ) => unknown;
}

export type WebSocketConstructor = {
    new (url: string): WebSocketLike;
    readonly CONNECTING?: number;
    readonly CLOSED?: number;
};

export interface WsMonitorOptions {
    WebSocketImpl?: WebSocketConstructor;
}

const DEFAULT_CONNECTING_STATE = 0;
const DEFAULT_CLOSED_STATE = 3;

function attachListener(
    socket: WebSocketLike,
    event: 'open' | 'error' | 'close',
    listener: (...args: any[]) => void,
): boolean {
    if (
        typeof socket.addEventListener === 'function' &&
        typeof socket.removeEventListener === 'function'
    ) {
        socket.addEventListener(event, listener);
        return true;
    }

    if (
        typeof socket.once === 'function' &&
        typeof socket.removeListener === 'function'
    ) {
        socket.once(event, listener);
        return true;
    }

    return false;
}

function detachListener(
    socket: WebSocketLike,
    event: 'open' | 'error' | 'close',
    listener: (...args: any[]) => void,
): void {
    try {
        if (typeof socket.removeEventListener === 'function') {
            socket.removeEventListener(event, listener);
            return;
        }

        if (typeof socket.removeListener === 'function') {
            socket.removeListener(event, listener);
        }
    } catch {
        // Listener cleanup must not throw.
    }
}

function shutdownSocket(socket: WebSocketLike): void {
    try {
        if (typeof socket.terminate === 'function') {
            socket.terminate();
        } else {
            socket.close();
        }
    } catch {
        // The connection may already be closed or closing.
    }
}

export class WsMonitor implements PulseMonitor {
    private readonly name: string;
    private readonly url: string;
    private readonly webSocketImpl: WebSocketConstructor | undefined;

    constructor(
        name: string,
        url: string,
        options: WsMonitorOptions = {},
    ) {
        this.name = name;
        this.url = url;
        this.webSocketImpl = options.WebSocketImpl;
    }

    async check(context?: MonitorContext): Promise<ServiceHealth> {
        const startedAt = performance.now();

        const result = (status: 'up' | 'down'): ServiceHealth => ({
            name: this.name,
            status,
            latency: Math.round(performance.now() - startedAt),
        });

        if (context?.signal.aborted) {
            return result('down');
        }

        const WebSocketImpl =
            this.webSocketImpl ??
            (globalThis as { WebSocket?: WebSocketConstructor }).WebSocket;

        if (typeof WebSocketImpl !== 'function') {
            return result('down');
        }

        const connectingState =
            typeof WebSocketImpl.CONNECTING === 'number'
                ? WebSocketImpl.CONNECTING
                : DEFAULT_CONNECTING_STATE;
        const closedState =
            typeof WebSocketImpl.CLOSED === 'number'
                ? WebSocketImpl.CLOSED
                : DEFAULT_CLOSED_STATE;

        return new Promise<ServiceHealth>((resolve) => {
            let socket: WebSocketLike | undefined;
            let settled = false;

            const cleanup = () => {
                context?.signal.removeEventListener('abort', onAbort);

                if (!socket) {
                    return;
                }

                detachListener(socket, 'open', onOpen);
                detachListener(socket, 'error', onError);
                detachListener(socket, 'close', onClose);
            };

            const finish = (status: 'up' | 'down') => {
                if (settled) {
                    return;
                }

                settled = true;
                cleanup();
                resolve(result(status));
            };

            const onShutdownError = () => {
                if (socket) {
                    detachListener(socket, 'error', onShutdownError);
                    shutdownSocket(socket);
                }
            };

            const onShutdownClose = () => {
                if (socket) {
                    detachListener(socket, 'error', onShutdownError);
                    detachListener(socket, 'close', onShutdownClose);
                }
            };

            const onOpen = () => {
                // Keep an error listener attached while closing the socket.
                // A shutdown error must not become an unhandled EventEmitter error.
                if (socket) {
                    attachListener(socket, 'error', onShutdownError);
                    attachListener(socket, 'close', onShutdownClose);
                }

                finish('up');

                if (socket) {
                    try {
                        socket.close();
                    } catch {
                        shutdownSocket(socket);
                    }
                }
            };

            const onError = () => {
                finish('down');

                if (socket) {
                    shutdownSocket(socket);
                }
            };

            const onClose = () => {
                finish('down');
            };

            const onAbort = () => {
                if (!socket) {
                    finish('down');
                    return;
                }

                const wasConnecting = socket.readyState === connectingState;

                // A CONNECTING socket can emit an error when terminated.
                if (wasConnecting) {
                    attachListener(socket, 'error', onShutdownError);
                    attachListener(socket, 'close', onShutdownClose);
                }

                finish('down');

                if (socket.readyState !== closedState) {
                    shutdownSocket(socket);
                }
            };

            try {
                socket = new WebSocketImpl(this.url);

                const openAttached = attachListener(socket, 'open', onOpen);
                const errorAttached = attachListener(socket, 'error', onError);
                const closeAttached = attachListener(socket, 'close', onClose);

                if (!openAttached || !errorAttached || !closeAttached) {
                    finish('down');
                    shutdownSocket(socket);
                    return;
                }

                context?.signal.addEventListener('abort', onAbort, {
                    once: true,
                });

                if (context?.signal.aborted) {
                    onAbort();
                }
            } catch {
                finish('down');
            }
        });
    }
}
