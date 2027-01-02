import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../features/auth/AuthContext';
import { onHostEvent } from '../services/host';
import { Library } from '../types';

interface Question<T> {
    ask: () => Promise<T>;
    /** The answer while there is none. Guests never get another one. */
    unknown: T;
    /** Events after which the answer may be a different one. */
    events: readonly string[];
}

/** An answer about the packages of all libraries that is kept up to date. Pass the same question object every time. */
export const useHostAnswer = <T,>(question: Question<T>, libraries: Library[]) => {
    const { isGuest } = useAuth();
    const [answer, setAnswer] = useState(question.unknown);
    const latest = useRef(0);
    const canAsk = !isGuest && libraries.length > 0;

    const reload = useCallback(() => {
        if (!canAsk) return;
        const asked = ++latest.current;
        const show = (next: T) => { if (asked === latest.current) setAnswer(next); };
        question.ask().then(next => show(next ?? question.unknown)).catch(error => {
            console.error('A question about the packages was not answered:', error);
            show(question.unknown);
        });
    }, [question, canAsk]);

    useEffect(() => {
        if (!canAsk) return setAnswer(question.unknown);
        reload();
        const stops = question.events.map(event => onHostEvent(event, reload));
        return () => { latest.current++; stops.forEach(stop => stop()); };
    }, [question, canAsk, reload, libraries]);

    return { answer, reload };
};
