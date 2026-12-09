export interface ServiceHealth {
    name: string;
    status: 'up' | 'down';
    latency: number;
}

export interface MonitorContext {
    signal: AbortSignal;
}

export interface PulseMonitor {
    check(context?: MonitorContext): Promise<ServiceHealth>;
}

export interface HealthEngineOptions {
    timeoutMs?: number;
    concurrency?: number;
}

export interface HealthReport {
    status: 'ok' | 'error';
    timestamp: string;
    services: ServiceHealth[];
}
