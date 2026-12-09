
import {
    MonitorContext,
    PulseMonitor,
    ServiceHealth,
} from '../../core/types/health.js';

export class ElasticsearchMonitor implements PulseMonitor {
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
                throw new Error('Invalid Elasticsearch client');
            }

            const response = await this.client.ping();

            if (context?.signal.aborted) {
                return result('down');
            }

            // Elasticsearch client versions may resolve ping() with
            // undefined on success, a boolean response, or { body: boolean }.
            if (
                response === false ||
                (typeof response === 'object' &&
                    response !== null &&
                    'body' in response &&
                    (response as { body?: unknown }).body === false)
            ) {
                return result('down');
            }

            return result('up');
        } catch {
            return result('down');
        }
    }
}
