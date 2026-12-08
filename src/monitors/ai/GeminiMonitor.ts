
import {
  MonitorContext,
  PulseMonitor,
  ServiceHealth,
} from '../../core/types/health.js';

export class GeminiMonitor implements PulseMonitor {
  private readonly name: string;
  private readonly apiKey: string;

  constructor(name: string, apiKey: string) {
    this.name = name;
    this.apiKey = apiKey;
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
      if (!this.apiKey || !this.apiKey.trim()) {
        return result('down');
      }

      const response = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models',
        {
          method: 'GET',
          headers: {
            'x-goog-api-key': this.apiKey,
          },
          ...(context?.signal ? { signal: context.signal } : {}),
        },
      );

      if (context?.signal.aborted) {
        if (response.body && !response.bodyUsed) {
          void response.body.cancel().catch(() => { });
        }

        return result('down');
      }

      if (response.body && !response.bodyUsed) {
        void response.body.cancel().catch(() => { });
      }

      return result(response.ok ? 'up' : 'down');
    } catch {
      return result('down');
    }
  }
}
