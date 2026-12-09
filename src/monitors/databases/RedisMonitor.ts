
import {
  MonitorContext,
  PulseMonitor,
  ServiceHealth,
} from '../../core/types/health.js';

export class RedisMonitor implements PulseMonitor {
  private readonly name: string;
  private readonly client: any;

  constructor(name: string, client: any) {
    this.name = name;
    this.client = client;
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

    try {
      if (!this.client || typeof this.client.ping !== 'function') {
        return result('down');
      }

      // node-redis exposes isReady. A socket can be open
      // without the client being ready to execute commands.
      if (
        typeof this.client.isReady === 'boolean' &&
        !this.client.isReady
      ) {
        return result('down');
      }

      // ioredis exposes a status string.
      if (
        typeof this.client.status === 'string' &&
        this.client.status !== 'ready'
      ) {
        return result('down');
      }

      const response = await this.client.ping();

      if (context?.signal.aborted) {
        return result('down');
      }

      // Redis PING should return PONG when the server responds.
      return result(response === 'PONG' ? 'up' : 'down');
    } catch {
      return result('down');
    }
  }
}
