import { RefObject, useEffect, useState } from 'react';
import { loadThumbnail } from '../../../../services/thumbnails';
import { VarPackage } from '../../../../types';

const PRELOAD_MARGIN = '200px';

/** The image of a card, or null if there is none. Once loaded it stays, so scrolling back never shows an empty card. */
export const useCardThumbnail = (pkg: VarPackage, cardRef: RefObject<Element>, isWaitingForScan: boolean) => {
    const [loadedSource, setLoadedSource] = useState<string | null | undefined>(undefined);
    const [isNearScreen, setIsNearScreen] = useState(false);
    const source = pkg.thumbnailBase64 ? `data:image/jpeg;base64,${pkg.thumbnailBase64}` : loadedSource;
    const isWanted = !isWaitingForScan && pkg.hasThumbnail && source === undefined;

    useEffect(() => {
        if (!isWanted) return;
        const observer = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return;
            setIsNearScreen(true);
            observer.disconnect();
        }, { rootMargin: PRELOAD_MARGIN });
        if (cardRef.current) observer.observe(cardRef.current);
        return () => observer.disconnect();
    }, [isWanted, cardRef]);

    useEffect(() => {
        if (!isWanted || !isNearScreen) return;
        let isCurrent = true;
        loadThumbnail(pkg.filePath).then(loaded => { if (isCurrent) setLoadedSource(loaded); });
        return () => { isCurrent = false; };
    }, [isWanted, isNearScreen, pkg.filePath]);

    return source;
};
