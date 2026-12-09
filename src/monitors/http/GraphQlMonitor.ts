
import {
  MonitorContext,
  PulseMonitor,
  ServiceHealth,
} from '../../core/types/health.js';

function isSuccessfulGraphQLResponse(value: unknown): boolean {
  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value)
  ) {
    return false;
  }

  const payload = value as Record<string, unknown>;

  if (
    !('data' in payload) ||
    typeof payload.data !== 'object' ||
    payload.data === null ||
    Array.isArray(payload.data)
  ) {
    return false;
  }

  // Any non-empty or non-array GraphQL errors indicate that the health
  // query did not complete successfully, even when partial data is present.
  if (
    payload.errors !== undefined &&
    (!Array.isArray(payload.errors) || payload.errors.length > 0)
  ) {
    return false;
  }

  return true;
}

function cancelResponseBody(response: Response): void {
  try {
    if (response.body && !response.bodyUsed) {
      void response.body.cancel().catch(() => { });
    }
  } catch {
    // Body cleanup must not change the health result.
  }
}

export class GraphQlMonitor implements PulseMonitor {
  private readonly name: string;
  private readonly endpoint: string;
  private readonly query: string;

  constructor(
    name: string,
    endpoint: string,
    query = '{ __typename }',
  ) {
    this.name = name;
    this.endpoint = endpoint;
    this.query = query;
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
      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ query: this.query }),
        ...(context?.signal ? { signal: context.signal } : {}),
      });

      if (context?.signal.aborted) {
        cancelResponseBody(response);
        return result('down');
      }

      if (!response.ok) {
        cancelResponseBody(response);
        return result('down');
      }

      const payload: unknown = await response.json();

      if (context?.signal.aborted) {
        return result('down');
      }

      return result(
        isSuccessfulGraphQLResponse(payload) ? 'up' : 'down',
      );
    } catch {
      return result('down');
    }
  }
}
