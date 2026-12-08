import type { NextFunction, Request, Response } from 'express';
import { runHealthChecks } from '../../core/engine/healthEngine.js';
import type { ExpressPulseConfig } from './types.js';

export function expressPulse(config: ExpressPulseConfig = {}) {
    const targetEndpoint = config.endpoint ?? '/health';

    return async function (
        req: Request,
        res: Response,
        next: NextFunction,
    ): Promise<void> {
        if (req.path !== targetEndpoint || req.method !== 'GET') {
            next();
            return;
        }

        try {
            const report = await runHealthChecks(
                config.monitors ?? [],
                {
                    ...(config.timeoutMs !== undefined
                        ? { timeoutMs: config.timeoutMs }
                        : {}),
                    ...(config.concurrency !== undefined
                        ? { concurrency: config.concurrency }
                        : {}),
                },
            );

            res.status(report.status === 'ok' ? 200 : 503).json(report);
        } catch (error) {
            // Explicit forwarding supports Express 4 and remains
            // compatible with Express 5.
            next(error);
        }
    };
}
