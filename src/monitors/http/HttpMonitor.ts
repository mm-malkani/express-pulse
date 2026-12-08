
import {
    MonitorContext,
    PulseMonitor,
    ServiceHealth,
} from '../../core/types/health.js';

export class HttpMonitor implements PulseMonitor {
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

        try {
            const response = await fetch(this.url, {
                method: 'GET',
                ...(context?.signal ? { signal: context.signal } : {}),
            });

            // We only need the response status. Cancel the unused body
            // to release resources without delaying the health check.
            try {
                if (response.body && !response.bodyUsed) {
                    void response.body.cancel().catch(() => { });
                }
            } catch {
                // Body cleanup must not change the health result.
            }

            if (context?.signal.aborted) {
                return result('down');
            }

            return result(response.ok ? 'up' : 'down');
        } catch {
            return result('down');
        }
    }
}
