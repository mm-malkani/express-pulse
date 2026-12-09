
import {
  MonitorContext,
  PulseMonitor,
  ServiceHealth,
} from '../../core/types/health.js';

export class ClaudeMonitor implements PulseMonitor {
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
      if (typeof this.apiKey !== 'string' || !this.apiKey.trim()) {
        return result('down');
      }

      const response = await fetch(
        'https://api.anthropic.com/v1/messages',
        {
          method: 'POST',
          headers: {
            'x-api-key': this.apiKey,
            'anthropic-version': '2023-06-01',
            'content-type': 'application/json',
          },
          // Deliberately malformed, so the API validates the request
          // without generating a message or consuming model tokens.
          body: JSON.stringify({}),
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

      // Anthropic should reject the malformed body with HTTP 400.
      // This confirms the endpoint is reachable and the key was
      // accepted far enough to reach request validation.
      return result(response.status === 400 ? 'up' : 'down');
    } catch {
      return result('down');
    }
  }
}
