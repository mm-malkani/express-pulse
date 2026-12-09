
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

export class MysqlMonitor implements PulseMonitor {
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

            let promiseClient = this.client;

            // mysql2 callback-style connections and pools expose
            // .promise(), which returns their Promise API wrapper.
            if (typeof this.client.promise === 'function') {
                promiseClient = this.client.promise();
            }

            if (
                !promiseClient ||
                typeof promiseClient.query !== 'function'
            ) {
                return result('down');
            }

            const queryResult = promiseClient.query('SELECT 1');

            // Do not mistake a callback-based Query object for a
            // completed Promise-based database operation.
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
