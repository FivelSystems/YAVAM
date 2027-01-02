import { useEffect, useState } from 'react';
import { loadThumbnail } from '../services/thumbnails';
import { VarPackage } from '../types';

/** The image of a package, once it is known to exist. */
export const useThumbnail = (pkg: VarPackage | null) => {
    const [source, setSource] = useState<string | undefined>(undefined);

    useEffect(() => {
        setSource(pkg?.thumbnailBase64 ? `data:image/jpeg;base64,${pkg.thumbnailBase64}` : undefined);
        if (!pkg || pkg.thumbnailBase64 || !pkg.hasThumbnail) return;

        let isCurrent = true;
        loadThumbnail(pkg.filePath).then(loaded => { if (isCurrent && loaded) setSource(loaded); });
        return () => { isCurrent = false; };
    }, [pkg]);

    return source;
};
