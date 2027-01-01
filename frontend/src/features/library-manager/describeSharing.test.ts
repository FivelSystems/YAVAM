import { describe, expect, it } from 'vitest';
import { Library } from '../../types';
import { describeSharing } from './describeSharing';

const library = (overrides: Partial<Library>) => ({
    isVisible: true, isLocked: false, hasPassword: false, canEdit: false, canDownload: true, canDownloadMany: true, ...overrides,
}) as Library;

describe('describeSharing', () => {
    it.each<[string, Partial<Library>]>([
        ['Other devices cannot see this library.', { isVisible: false, canEdit: true }],
        ['Other devices can look around and download.', {}],
        ['Other devices can look around, download one package at a time and make changes.', { canDownloadMany: false, canEdit: true }],
        ['Other devices can only look around.', { canDownload: false }],
        ['After signing in again, other devices can only look around.', { isLocked: true, canDownload: false }],
        ['With this library’s password, other devices can look around and download.', { isLocked: true, hasPassword: true }],
    ])('says "%s"', (sentence, overrides) => {
        expect(describeSharing(library(overrides))).toBe(sentence);
    });
});
