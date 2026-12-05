
import {
  MonitorContext,
  PulseMonitor,
  ServiceHealth,
} from '../config/types';

export class FirebaseAdminMonitor implements PulseMonitor {
  private readonly name: string;
  private readonly app: any;

  constructor(name: string, app: any) {
    this.name = name;
    this.app = app;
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
      if (
        !this.app ||
        typeof this.app !== 'object' ||
        !this.app.options ||
        typeof this.app.options !== 'object'
      ) {
        return result('down');
      }

      if (context?.signal.aborted) {
        return result('down');
      }

      return result('up');
    } catch {
      return result('down');
    }
  }
}
