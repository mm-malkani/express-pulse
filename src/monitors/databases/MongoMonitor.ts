
import {
    MonitorContext,
    PulseMonitor,
    ServiceHealth,
} from '../../core/types/health.js';

export class MongoMonitor implements PulseMonitor {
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
            let db;

            // Mongoose connection support.
            if (this.client?.connection?.db) {
                db = this.client.connection.db;
            }
            // Native MongoDB MongoClient support.
            else if (typeof this.client?.db === 'function') {
                db = this.client.db();
            } else {
                throw new Error('Invalid MongoDB client');
            }

            if (!db || typeof db.command !== 'function') {
                throw new Error('Invalid MongoDB database instance');
            }

            await db.command({ ping: 1 });

            if (context?.signal.aborted) {
                return result('down');
            }

            return result('up');
        } catch {
            return result('down');
        }
    }
}
