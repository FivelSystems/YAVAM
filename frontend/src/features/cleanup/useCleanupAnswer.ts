import { useCallback, useEffect, useState } from 'react';
import { CleanupAnswer, findCleanup, KeepPreference } from '../../services/cleanup';
import { onHostChange } from '../../services/host';
import { OWN_FILES_CHANGED } from '../../services/ownFiles';
import { VarPackage } from '../../types';

interface Result {
    /** What it was asked for. Something else means that the next answer is on its way. */
    preference: KeepPreference | null;
    packages: VarPackage[] | null;
    answer: CleanupAnswer | null;
    error: unknown;
}

const NOTHING: Result = { preference: null, packages: null, answer: null, error: null };

/** What could go from a library, asked again when its packages or the rule change. The last answer stays meanwhile. */
export const useCleanupAnswer = (libraryPath: string, packages: VarPackage[], preference: KeepPreference) => {
    const [result, setResult] = useState(NOTHING);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let isCurrent = true;
        findCleanup(libraryPath, preference)
            .then(answer => { if (isCurrent) setResult({ preference, packages, answer, error: null }); })
            .catch(error => { if (isCurrent) setResult({ preference, packages, answer: null, error }); });
        return () => { isCurrent = false; };
    }, [libraryPath, packages, preference, attempt]);

    useEffect(() => onHostChange([OWN_FILES_CHANGED], () => setAttempt(number => number + 1)), []);

    const retry = useCallback(() => {
        setResult(NOTHING);
        setAttempt(number => number + 1);
    }, []);

    return { answer: result.answer, error: result.error, isLoading: result.preference !== preference || result.packages !== packages, retry };
};
