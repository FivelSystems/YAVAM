import { useCallback, useEffect, useState } from 'react';
import { findFreeAgain, FreeAgain } from '../../services/cleanup';
import { tryHubAgain } from '../../services/discover';
import { onHostChange } from '../../services/host';
import { OWN_FILES_CHANGED } from '../../services/ownFiles';
import { VarPackage } from '../../types';
import { useDiscover } from '../discover/DiscoverContext';

interface Question {
    libraryPath: string;
    packages: VarPackage[];
    answer: Promise<FreeAgain>;
}

/** Kept outside the screen, so leaving Cleanup neither loses the answer nor asks the VaM Hub twice. */
let lastQuestion: Question | null = null;

const askOnce = (libraryPath: string, packages: VarPackage[]) => {
    if (lastQuestion?.libraryPath === libraryPath && lastQuestion.packages === packages) return lastQuestion.answer;
    const question: Question = { libraryPath, packages, answer: findFreeAgain(libraryPath) };
    lastQuestion = question;
    question.answer.catch(() => { if (lastQuestion === question) lastQuestion = null; });
    return question.answer;
};

/** Which packages of a library the VaM Hub has for free. Asks by itself while looking online is on, and again when the packages change. */
export const useFreeAgain = (libraryPath: string, packages: VarPackage[]) => {
    const { isOnline } = useDiscover();
    const [attempt, setAttempt] = useState(0);
    const [result, setResult] = useState<FreeAgain | null>(null);
    const [error, setError] = useState<unknown>(null);

    useEffect(() => {
        if (!isOnline) return;
        let isCurrent = true;
        const settle = (next: FreeAgain | null, failure: unknown) => {
            if (!isCurrent) return;
            setResult(next);
            setError(failure);
        };
        askOnce(libraryPath, packages).then(next => settle(next, null)).catch(failure => settle(null, failure));
        return () => { isCurrent = false; };
    }, [libraryPath, packages, isOnline, attempt]);

    useEffect(() => onHostChange([OWN_FILES_CHANGED], () => {
        lastQuestion = null;
        setAttempt(number => number + 1);
    }), []);

    const retry = useCallback(async () => {
        setError(null);
        await tryHubAgain().catch(() => undefined);
        setAttempt(number => number + 1);
    }, []);

    return {
        isOnline,
        result: isOnline ? result : null,
        error: isOnline ? error : null,
        isAsking: Boolean(isOnline) && !result && !error,
        retry,
    };
};

export type FreeAgainSearch = ReturnType<typeof useFreeAgain>;
