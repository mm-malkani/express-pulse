
import WebSocket = require('ws');
import {
  MonitorContext,
  PulseMonitor,
  ServiceHealth,
} from '../config/types';

export class WsMonitor implements PulseMonitor {
  private readonly name: string;
  private readonly url: string;

  constructor(name: string, url: string) {
    this.name = name;
    this.url = url;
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

    return new Promise<ServiceHealth>((resolve) => {
      let socket: WebSocket | undefined;
      let settled = false;

      const cleanup = () => {
        if (!socket) return;

        socket.removeListener('open', onOpen);
        socket.removeListener('error', onError);
        socket.removeListener('close', onClose);
        context?.signal.removeEventListener('abort', onAbort);
      };

      const finish = (status: 'up' | 'down') => {
        if (settled) return;

        settled = true;
        cleanup();
        resolve(result(status));
      };

      const onOpen = () => {
        // Keep an error listener attached while closing the socket.
        // A shutdown error must not become an unhandled EventEmitter error.
        socket?.once('error', onShutdownError);

        finish('up');

        try {
          socket?.close();
        } catch {
          try {
            socket?.terminate();
          } catch {
            // The connection may already be closed.
          }
        }
      };

      const onShutdownError = () => {
        try {
          socket?.terminate();
        } catch {
          // The connection may already be closed.
        }
      };

      const onError = () => {
        finish('down');

        try {
          socket?.terminate();
        } catch {
          // The connection may already be closed.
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

        const wasConnecting =
          socket.readyState === WebSocket.CONNECTING;

        // A CONNECTING socket can emit an error when terminated.
        if (wasConnecting) {
          socket.once('error', () => { });
        }

        finish('down');

        if (socket.readyState !== WebSocket.CLOSED) {
          try {
            socket.terminate();
          } catch {
            // The connection may already be closed.
          }
        }
      };

      try {
        socket = new WebSocket(this.url);

        socket.once('open', onOpen);
        socket.once('error', onError);
        socket.once('close', onClose);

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
