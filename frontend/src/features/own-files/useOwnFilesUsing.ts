import { useEffect, useState } from 'react';
import { onHostChange } from '../../services/host';
import { findOwnFilesUsing, OWN_FILES_CHANGED, OwnFilesAnswer } from '../../services/ownFiles';

/** The own files that would miss a package, or null while that is not known. Guests cannot ask. */
export const useOwnFilesUsing = (filePath: string, isAllowed: boolean) => {
    const [known, setKnown] = useState<{ filePath: string; answer: OwnFilesAnswer } | null>(null);
    useEffect(() => {
        if (!isAllowed) return;
        let isCurrent = true;
        const load = () => void findOwnFilesUsing(filePath)
            .then(answer => { if (isCurrent) setKnown({ filePath, answer }); })
            .catch(() => { if (isCurrent) setKnown(null); });
        load();
        const stopListening = onHostChange([OWN_FILES_CHANGED], load);
        return () => { isCurrent = false; stopListening(); };
    }, [filePath, isAllowed]);
    return known?.filePath === filePath ? known.answer : null;
};
