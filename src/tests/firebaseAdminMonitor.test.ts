
import { describe, it, expect } from 'vitest';
import { FirebaseAdminMonitor } from '../monitors/FirebaseAdminMonitor';

describe('FirebaseAdminMonitor', () => {
    it('reports up when a valid app-like object is provided', async () => {
        const app = {
            name: '[DEFAULT]',
            options: {
                projectId: 'test-project',
            },
        };

        const monitor = new FirebaseAdminMonitor('firebase', app);
        const result = await monitor.check();

        expect(result.name).toBe('firebase');
        expect(result.status).toBe('up');
        expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('reports up when the app has options without a project ID', async () => {
        const app = {
            name: '[DEFAULT]',
            options: {},
        };

        const monitor = new FirebaseAdminMonitor('firebase', app);
        const result = await monitor.check();

        expect(result.status).toBe('up');
    });

    it('reports down when the app is null', async () => {
        const monitor = new FirebaseAdminMonitor('firebase', null);
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports down when the app options are missing', async () => {
        const monitor = new FirebaseAdminMonitor('firebase', {
            name: '[DEFAULT]',
        });

        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('reports down when the app options are invalid', async () => {
        const monitor = new FirebaseAdminMonitor('firebase', {
            name: '[DEFAULT]',
            options: null,
        });

        const result = await monitor.check();

        expect(result.status).toBe('down');
    });

    it('does not report up when the signal is already aborted', async () => {
        const controller = new AbortController();
        controller.abort();

        const monitor = new FirebaseAdminMonitor('firebase', {
            name: '[DEFAULT]',
            options: {},
        });

        const result = await monitor.check({ signal: controller.signal });

        expect(result.status).toBe('down');
    });

    it('reports down when accessing app options throws', async () => {
        const app = Object.defineProperty({}, 'options', {
            get() {
                throw new Error('App access failed');
            },
        });

        const monitor = new FirebaseAdminMonitor('firebase', app);
        const result = await monitor.check();

        expect(result.status).toBe('down');
    });
});
