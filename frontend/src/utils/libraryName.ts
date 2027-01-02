import { normalizePath } from './normalizePath';

/** The folder name shown for a library that has no name of its own, from its full path. */
export const libraryName = (path: string): string => path.split(/[/\\]/).filter(Boolean).pop() ?? path;

/** Whether a file lies in a folder or anywhere below it. */
export const isInFolder = (filePath: string, folder: string): boolean =>
    normalizePath(filePath).startsWith(`${normalizePath(folder).replace(/\/+$/, '')}/`);
