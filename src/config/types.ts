
export interface ExpressPulseConfig {
    endpoint?: string;
    monitors?: PulseMonitor[];
    timeoutMs?: number;
    concurrency?: number;
}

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
