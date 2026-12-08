
import {
    MonitorContext,
    PulseMonitor,
    ServiceHealth,
} from '../../core/types/health.js';

export class KafkaMonitor implements PulseMonitor {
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
            if (
                !this.client ||
                typeof this.client.fetchMetadata !== 'function'
            ) {
                throw new Error('Invalid Kafka client');
            }

            await this.client.fetchMetadata();

            if (context?.signal.aborted) {
                return result('down');
            }

            return result('up');
        } catch {
            return result('down');
        }
    }
}
