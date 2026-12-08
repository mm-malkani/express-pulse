
import {
  MonitorContext,
  PulseMonitor,
  ServiceHealth,
} from '../../core/types/health.js';

export class RabbitMqMonitor implements PulseMonitor {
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

    let channel: any;

    try {
      if (
        !this.client ||
        typeof this.client.createChannel !== 'function'
      ) {
        throw new Error('Invalid RabbitMQ client');
      }

      channel = await this.client.createChannel();

      if (!channel || typeof channel.close !== 'function') {
        throw new Error('Invalid RabbitMQ channel');
      }

      await channel.close();

      if (context?.signal.aborted) {
        return result('down');
      }

      return result('up');
    } catch {
      return result('down');
    }
  }
}
