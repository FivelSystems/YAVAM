import { RefObject, useEffect, useState } from 'react';
import { getStoredToken } from '../../../../services/auth';
import { VarPackage } from '../../../../types';

const PRELOAD_MARGIN = '200px';

/** The image of a card. Once loaded it stays, so scrolling back never shows an empty card. */
export const useCardThumbnail = (pkg: VarPackage, cardRef: RefObject<Element>, isWaitingForScan: boolean) => {
    const [loadedSource, setLoadedSource] = useState<string | undefined>(undefined);
    const [isNearScreen, setIsNearScreen] = useState(false);
    const source = pkg.thumbnailBase64 ? `data:image/jpeg;base64,${pkg.thumbnailBase64}` : loadedSource;

    useEffect(() => {
        if (isWaitingForScan || !pkg.hasThumbnail || source) return;

        if (!window.go) {
            setLoadedSource(`/api/thumbnail?filePath=${encodeURIComponent(pkg.filePath)}&token=${getStoredToken() || ''}`);
            return;
        }

        const observer = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return;
            setIsNearScreen(true);
            observer.disconnect();
        }, { rootMargin: PRELOAD_MARGIN });
        if (cardRef.current) observer.observe(cardRef.current);
        return () => observer.disconnect();
    }, [pkg.filePath, pkg.hasThumbnail, isWaitingForScan, source, cardRef]);

    useEffect(() => {
        if (isWaitingForScan || !window.go || !isNearScreen || !pkg.hasThumbnail || source) return;
        window.go.main.App.GetPackageThumbnail(pkg.filePath)
            .then((base64: string) => { if (base64) setLoadedSource(`data:image/jpeg;base64,${base64}`); })
            .catch((error: unknown) => console.error('Thumb load failed:', error));
    }, [isNearScreen, pkg.hasThumbnail, pkg.filePath, isWaitingForScan, source]);

    return source;
};
