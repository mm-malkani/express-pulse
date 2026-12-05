
import {
    MonitorContext,
    PulseMonitor,
    ServiceHealth,
} from '../config/types';

export class S3Monitor implements PulseMonitor {
    private readonly name: string;
    private readonly bucketUrl: string;

    constructor(name: string, bucketUrl: string) {
        this.name = name;
        this.bucketUrl = bucketUrl;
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
            const response = await fetch(this.bucketUrl, {
                method: 'HEAD',
                ...(context?.signal ? { signal: context.signal } : {}),
            });

            if (context?.signal.aborted) {
                return result('down');
            }

            return result(response.ok ? 'up' : 'down');
        } catch {
            return result('down');
        }
    }
}
