import { useCallback, useState } from 'react';

const STORAGE_KEY = 'foldDependencies';

/** Which cards hide their dependencies. Folding all of them is remembered on this device, single ones are not. */
export const useFoldedCards = () => {
    const [foldsByDefault, setFoldsByDefault] = useState(() => localStorage.getItem(STORAGE_KEY) === 'true');
    const [exceptions, setExceptions] = useState<ReadonlySet<string>>(new Set());

    const isFolded = useCallback((root: string) => foldsByDefault !== exceptions.has(root), [foldsByDefault, exceptions]);
    const toggleFold = useCallback((root: string) => setExceptions(previous => {
        const next = new Set(previous);
        if (!next.delete(root)) next.add(root);
        return next;
    }), []);
    const foldAll = useCallback((folds: boolean) => {
        localStorage.setItem(STORAGE_KEY, String(folds));
        setFoldsByDefault(folds);
        setExceptions(new Set());
    }, []);
    return { isFolded, toggleFold, foldAll };
};
