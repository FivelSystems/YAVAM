/** The folder name shown for a library, from its full path. */
export const libraryName = (path: string): string => path.split(/[/\\]/).filter(Boolean).pop() ?? path;
