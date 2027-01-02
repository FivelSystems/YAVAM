import { vi } from 'vitest';

/** Stands in for the pocket, so that components with a pocket button can be tested alone. */
export const fakePocket = {
    pocket: [] as string[],
    pocketCount: 0,
    isInPocket: vi.fn((_pkg: unknown) => false),
    addToPocket: vi.fn(),
    dropFromPocket: vi.fn(),
    openPocket: vi.fn(),
    act: vi.fn(),
};

/** Everything is allowed, as in the desktop window. */
export const fullAccess = { canEdit: () => true, canAdd: () => true, isPaused: () => false, canDownload: () => true, canDownloadMany: () => true, isLocked: () => false, needsOwnPassword: () => false };
