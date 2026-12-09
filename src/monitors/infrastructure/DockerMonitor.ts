
import { request as httpRequest } from 'node:http';
import {
  MonitorContext,
  PulseMonitor,
  ServiceHealth,
} from '../../core/types/health.js';

export class DockerMonitor implements PulseMonitor {
  private readonly name: string;
  private readonly socketPath: string;

  constructor(name: string, socketPath = '/var/run/docker.sock') {
    this.name = name;
    this.socketPath = socketPath;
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
      let settled = false;
      let responseCompleted = false;
      let request: ReturnType<typeof httpRequest> | undefined;

      const finish = (status: 'up' | 'down') => {
        if (settled) return;

        settled = true;
        context?.signal.removeEventListener('abort', onAbort);
        resolve(result(status));
      };

      const onAbort = () => {
        finish('down');
        request?.destroy();
      };

      try {
        request = httpRequest(
          {
            socketPath: this.socketPath,
            path: '/_ping',
            method: 'GET',
          },
          (response) => {
            response.once('error', () => finish('down'));
            response.once('aborted', () => finish('down'));

            response.once('end', () => {
              responseCompleted = true;
              finish(response.statusCode === 200 ? 'up' : 'down');
            });

            response.once('close', () => {
              if (!responseCompleted) {
                finish('down');
              }
            });

            response.resume();
          },
        );

        request.once('error', () => finish('down'));

        context?.signal.addEventListener('abort', onAbort, {
          once: true,
        });

        if (context?.signal.aborted) {
          onAbort();
          return;
        }

        request.end();
      } catch {
        finish('down');
      }
    });
  }
}
