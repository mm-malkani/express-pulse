import { HealthConfigurationError } from '../errors/healthErrors.js';
import type {
    HealthEngineOptions,
    HealthReport,
    PulseMonitor,
    ServiceHealth,
} from '../types/health.js';

export type { HealthEngineOptions, HealthReport };

const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_CONCURRENCY = 10;
const MAX_TIMEOUT_MS = 2_147_483_647;

function isValidServiceHealth(value: unknown): value is ServiceHealth {
    if (
        typeof value !== 'object' ||
        value === null ||
        Array.isArray(value)
    ) {
        return false;
    }

    const result = value as Record<string, unknown>;

    return (
        typeof result.name === 'string' &&
        result.name.trim().length > 0 &&
        (result.status === 'up' || result.status === 'down') &&
        typeof result.latency === 'number' &&
        Number.isFinite(result.latency) &&
        result.latency >= 0
    );
}

function getMonitorName(
    monitor: PulseMonitor,
    index: number,
): string {
    try {
        // Existing monitor classes keep their names in a private
        // runtime property. Read it defensively for failure reporting.
        const candidate = (
            monitor as unknown as { name?: unknown }
        )?.name;

        if (
            typeof candidate === 'string' &&
            candidate.trim().length > 0
        ) {
            return candidate;
        }
    } catch {
        // Fall back to a stable generated name.
    }

    return `monitor-${index + 1}`;
}

async function checkMonitor(
    monitor: PulseMonitor,
    index: number,
    timeoutMs: number,
): Promise<ServiceHealth> {
    const controller = new AbortController();
    const startedAt = performance.now();
    const fallbackName = getMonitorName(monitor, index);

    let timeout: ReturnType<typeof setTimeout> | undefined;

    const downResult = (): ServiceHealth => ({
        name: fallbackName,
        status: 'down',
        latency: Math.round(performance.now() - startedAt),
    });

    try {
        if (!monitor || typeof monitor.check !== 'function') {
            return downResult();
        }

        const checkPromise = Promise.resolve().then(() =>
            monitor.check({ signal: controller.signal }),
        );

        const timeoutPromise = new Promise<never>((_, reject) => {
            timeout = setTimeout(() => {
                controller.abort();
                reject(new Error('Monitor timed out'));
            }, timeoutMs);
        });

        const result: unknown = await Promise.race([
            checkPromise,
            timeoutPromise,
        ]);

        if (!isValidServiceHealth(result)) {
            return downResult();
        }

        return {
            name: result.name,
            status: result.status,
            latency: Math.round(performance.now() - startedAt),
        };
    } catch {
        return downResult();
    } finally {
        if (timeout !== undefined) {
            clearTimeout(timeout);
        }
    }
}

export async function runHealthChecks(
    monitors: PulseMonitor[] = [],
    options: HealthEngineOptions = {},
): Promise<HealthReport> {
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;

    if (
        !Number.isInteger(timeoutMs) ||
        timeoutMs <= 0 ||
        timeoutMs > MAX_TIMEOUT_MS
    ) {
        throw new HealthConfigurationError(
            `timeoutMs must be an integer between 1 and ${MAX_TIMEOUT_MS}`,
        );
    }

    if (!Number.isInteger(concurrency) || concurrency <= 0) {
        throw new HealthConfigurationError(
            'concurrency must be a positive integer',
        );
    }

    if (!Array.isArray(monitors)) {
        throw new HealthConfigurationError('monitors must be an array');
    }

    if (monitors.length === 0) {
        return {
            status: 'error',
            timestamp: new Date().toISOString(),
            services: [],
        };
    }

    const services = new Array<ServiceHealth>(monitors.length);
    let nextIndex = 0;

    const worker = async (): Promise<void> => {
        while (true) {
            const index = nextIndex++;

            if (index >= monitors.length) {
                return;
            }

            const monitor = monitors[index];

            // noUncheckedIndexedAccess means the value may be undefined.
            services[index] = await checkMonitor(
                monitor as PulseMonitor,
                index,
                timeoutMs,
            );
        }
    };

    const workerCount = Math.min(concurrency, monitors.length);

    await Promise.all(
        Array.from({ length: workerCount }, () => worker()),
    );

    return {
        status: services.every((service) => service.status === 'up')
            ? 'ok'
            : 'error',
        timestamp: new Date().toISOString(),
        services,
    };
}
