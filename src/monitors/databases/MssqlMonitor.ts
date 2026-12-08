
import {
    MonitorContext,
    PulseMonitor,
    ServiceHealth,
} from '../../core/types/health.js';

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
    return (
        (typeof value === 'object' && value !== null) ||
        typeof value === 'function'
    ) && typeof (value as { then?: unknown }).then === 'function';
}

export class MssqlMonitor implements PulseMonitor {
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
            if (!this.client) {
                return result('down');
            }

            let queryResult: unknown;

            // The standard node-mssql ConnectionPool API.
            if (typeof this.client.request === 'function') {
                const request = this.client.request();

                if (!request || typeof request.query !== 'function') {
                    return result('down');
                }

                queryResult = request.query('SELECT 1');
            } else if (typeof this.client.query === 'function') {
                // Retain compatibility with clients that expose
                // a direct Promise-based query method.
                queryResult = this.client.query('SELECT 1');
            } else {
                return result('down');
            }

            if (!isPromiseLike(queryResult)) {
                return result('down');
            }

            await queryResult;

            if (context?.signal.aborted) {
                return result('down');
            }

            return result('up');
        } catch {
            return result('down');
        }
    }
}
