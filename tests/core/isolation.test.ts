import { describe, expect, it, vi } from 'vitest';

vi.mock('express', () => {
    throw new Error('Core must not import express');
});

vi.mock('ws', () => {
    throw new Error('Core must not import ws');
});

vi.mock('firebase-admin', () => {
    throw new Error('Core must not import firebase-admin');
});

describe('core import isolation', () => {
    it('imports and executes core without Express or optional SDKs', async () => {
        const {
            HealthConfigurationError,
            runHealthChecks,
        } = await import('../../src/core/index.js');

        const report = await runHealthChecks([
            {
                check: async () => ({
                    name: 'custom-service',
                    status: 'up',
                    latency: 1,
                }),
            },
        ]);

        expect(report.status).toBe('ok');
        expect(report.services).toHaveLength(1);
        await expect(
            runHealthChecks([], { timeoutMs: 0 }),
        ).rejects.toBeInstanceOf(HealthConfigurationError);
    });
});
