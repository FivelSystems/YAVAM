import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { initWailsPolyfill } from './wails-polyfill';

describe('Wails Polyfill SSE Logic', () => {
    let mockEventSource: any;
    let storedToken: string | null;

    beforeEach(() => {
        // Mock Window.go (Force Web Mode)
        // @ts-ignore
        delete window.go;
        // @ts-ignore
        delete window.runtime; // Force Polyfill Init

        storedToken = 'token';

        // Mock EventSource
        mockEventSource = {
            close: vi.fn(),
            onmessage: null,
            onerror: null,
        };

        const MockEventSource = vi.fn(function () {
            return mockEventSource;
        });
        globalThis.EventSource = MockEventSource as any;

        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ticket: 'one-use' }) })));
        vi.stubGlobal('localStorage', { getItem: () => storedToken, setItem: vi.fn(), removeItem: vi.fn() });
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.clearAllMocks();
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('should stop reconnecting if auth:logout event is fired', async () => {
        initWailsPolyfill();
        await vi.advanceTimersByTimeAsync(0);
        expect(globalThis.EventSource).toHaveBeenCalled();

        // Simulate Error
        mockEventSource.onerror(new Event('error'));
        expect(mockEventSource.close).toHaveBeenCalled();

        // Fire Logout Event
        window.dispatchEvent(new Event('auth:logout'));

        // Fast forward time
        await vi.advanceTimersByTimeAsync(60000);

        // Should NOT have reconnected
        expect(globalThis.EventSource).toHaveBeenCalledTimes(1);
    });

    it('asks for no events while nobody is signed in', async () => {
        storedToken = null;
        initWailsPolyfill();
        await vi.advanceTimersByTimeAsync(60000);
        expect(globalThis.EventSource).not.toHaveBeenCalled();
        window.dispatchEvent(new Event('auth:logout'));
    });

    it('says that events may be missing once it is connected again', async () => {
        initWailsPolyfill();
        const missed = vi.fn();
        window.runtime.EventsOn('events:missed', missed);
        window.dispatchEvent(new Event('auth:login'));
        await vi.advanceTimersByTimeAsync(0);
        mockEventSource.onopen();
        const before = missed.mock.calls.length;

        mockEventSource.onerror(new Event('error'));
        await vi.advanceTimersByTimeAsync(60000);
        expect(missed).toHaveBeenCalledTimes(before);
        mockEventSource.onopen();
        expect(missed).toHaveBeenCalledTimes(before + 1);
    });

    it('connects right after login even while a pre-login retry is pending', async () => {
        initWailsPolyfill();
        window.dispatchEvent(new Event('auth:login'));
        await vi.advanceTimersByTimeAsync(0);
        mockEventSource.onerror(new Event('error'));
        const attemptsBeforeLogin = vi.mocked(globalThis.EventSource).mock.calls.length;

        window.dispatchEvent(new Event('auth:login'));
        await vi.advanceTimersByTimeAsync(0);

        expect(vi.mocked(globalThis.EventSource).mock.calls.length).toBeGreaterThan(attemptsBeforeLogin);
    });
});
