import { useCallback, useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { useToasts } from '../../../context/ToastContext';
import { formatBytes } from '../../../utils/format';
import { describeBackendError } from '../../../utils/passwordRules';
import { SettingRow } from './SettingRow';

/** Small copies of package images, kept so the grid opens faster. */
export const SavedImagesSetting = () => {
    const { addToast } = useToasts();
    const [bytes, setBytes] = useState<number | null>(null);
    const [isClearing, setIsClearing] = useState(false);

    const refresh = useCallback(async () => {
        try {
            // @ts-ignore
            setBytes(await window.go.main.App.GetThumbnailCacheSize());
        } catch {
            setBytes(null);
        }
    }, []);
    useEffect(() => { refresh(); }, [refresh]);

    const clear = async () => {
        setIsClearing(true);
        try {
            // @ts-ignore
            await window.go.main.App.ClearThumbnailCache();
            addToast(`Saved images cleared.${bytes === null ? '' : ` ${formatBytes(bytes, 1)} freed.`}`, 'success');
        } catch (error) {
            addToast(`Not every saved image was cleared: ${describeBackendError(error)}`, 'error');
        }
        await refresh();
        setIsClearing(false);
    };

    return (
        <SettingRow title="Saved images" note={`They make browsing faster and come back by themselves.${bytes === null ? '' : ` Now ${formatBytes(bytes, 1)}.`}`}>
            <Button variant="secondary" onClick={clear} loading={isClearing} disabled={!bytes}>Clear</Button>
        </SettingRow>
    );
};
