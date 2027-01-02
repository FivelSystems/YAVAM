import { vi } from 'vitest';

/** Stands in for what Discover shares, so that components with a link to it can be tested alone. */
export const fakeDiscover = {
    isOnline: false,
    switchOnline: vi.fn(async (_isOnline: boolean) => true),
    openId: null,
    open: vi.fn(),
    missingFor: null,
    findMissingFor: vi.fn(),
    query: '',
    setQuery: vi.fn(),
};
