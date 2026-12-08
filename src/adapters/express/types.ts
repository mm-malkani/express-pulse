import type { PulseMonitor } from '../../core/types/health.js';

export interface ExpressPulseConfig {
    endpoint?: string;
    monitors?: PulseMonitor[];
    timeoutMs?: number;
    concurrency?: number;
}
