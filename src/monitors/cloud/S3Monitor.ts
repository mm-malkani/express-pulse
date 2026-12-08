
import {
    MonitorContext,
    PulseMonitor,
    ServiceHealth,
} from '../../core/types/health.js';

/**
 * Probes an S3 bucket or object endpoint using an unauthenticated HTTP HEAD
 * request. Intended for public buckets or presigned URLs; private S3 buckets
 * return 403 Forbidden and report as down.
 */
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
