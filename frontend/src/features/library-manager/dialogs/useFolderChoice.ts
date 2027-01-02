import { useEffect, useState } from 'react';
import { useLibraryContext } from '../../../context/LibraryContext';
import { hostApp } from '../../../services/host';
import { readOwnFiles } from '../../../services/ownFileFolders';
import { isSamePath } from '../../../utils/normalizePath';

/** What the host says about a folder (`gamefolder.Check`). */
export interface FolderCheck {
    kind: 'fine' | 'game' | 'content' | 'above' | 'scenes' | 'windows' | 'drive';
    isRefused: boolean;
    message: string;
    /** The folder that was probably meant, or "". */
    suggestion: string;
    /** The game next to the folder whose own files can be read along. */
    game?: string;
}

const TYPING_PAUSE_MS = 250;

/** A folder that is being picked, and whether it can become a library. */
export const useFolderChoice = () => {
    const { libraries } = useLibraryContext();
    const [typed, setTyped] = useState('');
    const [wantsOnlyRead, setWantsOnlyRead] = useState<boolean | null>(null);
    const [protectsOwnFiles, setProtectsOwnFiles] = useState(true);
    const [answer, setAnswer] = useState<{ folder: string; check: FolderCheck | null } | null>(null);
    const setFolder = (path: string) => {
        setTyped(path);
        setWantsOnlyRead(null);
    };
    const folder = typed.trim();
    const isLibrary = (path: string) => libraries.some(library => isSamePath(library, path));
    const isKnown = folder !== '' && isLibrary(folder);
    const needsCheck = folder !== '' && !isKnown;

    useEffect(() => {
        if (!needsCheck) return;
        let isCurrent = true;
        const timer = setTimeout(async () => {
            // Without an answer the host still refuses a wrong folder when it is added.
            const check: FolderCheck | null = await hostApp().CheckLibraryFolder(folder).catch(() => null);
            if (isCurrent) setAnswer({ folder, check });
        }, TYPING_PAUSE_MS);
        return () => {
            isCurrent = false;
            clearTimeout(timer);
        };
    }, [folder, needsCheck]);

    const isChecked = needsCheck && answer?.folder === folder;
    const check = isChecked ? answer.check : null;
    const isSuggestionKnown = Boolean(check?.suggestion) && isLibrary(check!.suggestion);
    const canOnlyRead = check?.kind === 'scenes' || (check?.kind === 'game' && !isSuggestionKnown);
    const isOnlyRead = canOnlyRead && (wantsOnlyRead ?? check.kind === 'scenes');
    return {
        typed,
        setFolder,
        folder,
        check,
        isKnown,
        isSuggestionKnown,
        /** True for a folder that can become a library, or can be read. */
        isReady: isChecked && (!check?.isRefused || isOnlyRead),
        /** It holds own files, which YAVAM can read without making it a library. */
        canOnlyRead,
        isOnlyRead,
        setIsOnlyRead: setWantsOnlyRead,
        protectsOwnFiles,
        setProtectsOwnFiles,
    };
};

export type FolderChoice = ReturnType<typeof useFolderChoice>;

/** Turns what was picked into a library. Resolves to whether that worked. */
export const useAddFolder = () => {
    const { addLibrary } = useLibraryContext();
    return async ({ folder, check, protectsOwnFiles }: FolderChoice, name = '') => {
        if (!await addLibrary(folder, name)) return false;
        if (check?.game && !protectsOwnFiles) await readOwnFiles(check.game, false);
        return true;
    };
};
