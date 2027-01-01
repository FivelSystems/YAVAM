import { ReactNode } from 'react';
import { DownloadCloud, Loader2 } from 'lucide-react';
import { ScreenNotice } from '../../../components/common/ScreenNotice';
import { GoOnlineButton } from '../../discover/components/GoOnlineButton';
import { HubTrouble } from '../../discover/components/HubTrouble';
import { FreeAgainSearch } from '../useFreeAgain';

/** Shows its children once the VaM Hub has answered, and until then what it is waiting for. */
export const AvailableOnlineGate = ({ search: { isOnline, result, error, isAsking, retry }, children }: { search: FreeAgainSearch; children: ReactNode }) => {
    if (isOnline === null) return null;
    if (result) return <>{children}</>;
    if (isAsking) {
        return <ScreenNotice Icon={Loader2} title="Asking the VaM Hub"><p>A large library can take a while the first time.</p></ScreenNotice>;
    }
    if (error) return <HubTrouble error={error} onRetry={() => void retry()} />;
    return (
        <ScreenNotice Icon={DownloadCloud} title="Free up space">
            <p>YAVAM can show which of your healthy packages the VaM Hub has too, at no cost. You could delete those and download them again when you need them.</p>
            <p className="text-muted">The Hub sees the names of packages that it lists itself, and no others.</p>
            <GoOnlineButton />
        </ScreenNotice>
    );
};
