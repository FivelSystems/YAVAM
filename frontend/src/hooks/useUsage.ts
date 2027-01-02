import { useMemo } from 'react';
import { OWN_FILES_CHANGED } from '../services/ownFiles';
import { fetchUsage, Usage } from '../services/usage';
import { Library } from '../types';
import { useHostAnswer } from './useHostAnswer';

const QUESTION = {
    ask: fetchUsage,
    unknown: { gap: 'unknown', unreadIn: [], isOwnChecked: false, ownFamilies: [] } as Usage,
    events: [OWN_FILES_CHANGED, 'library:changed'],
};

/** Asks again whenever a library or the user's own files were read. Guests are not told. */
export const useUsage = (libraries: Library[]) => {
    const { answer: usage } = useHostAnswer(QUESTION, libraries);
    const ownFamilies = useMemo(() => new Set(usage.ownFamilies), [usage]);
    return { usageGap: usage.gap, unreadIn: usage.unreadIn, isOwnChecked: usage.isOwnChecked, ownFamilies };
};
