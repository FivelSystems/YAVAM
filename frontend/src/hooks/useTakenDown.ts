import { useEffect } from 'react';
import { ONLINE_CHANGED_EVENT } from '../services/discover';
import { OWN_FILES_CHANGED } from '../services/ownFiles';
import { fetchTakenDown, TAKEN_DOWN_CHANGED, TakenDownAnswer } from '../services/takenDown';
import { Library } from '../types';
import { useHostAnswer } from './useHostAnswer';

/** The computer decides when it is time to check again, but only while somebody asks. */
const ASK_AGAIN_MS = 10 * 60 * 1000;

const QUESTION = {
    ask: fetchTakenDown,
    unknown: { gap: 'unknown', packages: {} } as TakenDownAnswer,
    // The end of a scan is announced together with the own files.
    events: [TAKEN_DOWN_CHANGED, ONLINE_CHANGED_EVENT, 'library:changed', OWN_FILES_CHANGED],
};

/** Packages that nobody can download any more. Guests are not told. */
export const useTakenDown = (libraries: Library[]) => {
    const { answer, reload } = useHostAnswer(QUESTION, libraries);
    useEffect(() => {
        const timer = setInterval(reload, ASK_AGAIN_MS);
        return () => clearInterval(timer);
    }, [reload]);
    return { takenDownGap: answer.gap, takenDown: answer.packages, askTakenDownAgain: reload };
};
