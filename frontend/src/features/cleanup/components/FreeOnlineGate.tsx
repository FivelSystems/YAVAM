import { ReactNode } from 'react';
import { DownloadCloud, Loader2 } from 'lucide-react';
import { ScreenNotice } from '../../../components/common/ScreenNotice';
import { Button } from '../../../components/ui/Button';
import { GoOnlineButton } from '../../discover/components/GoOnlineButton';
import { HubTrouble } from '../../discover/components/HubTrouble';
import { FreeAgainSearch } from '../useFreeAgain';

/** Shows its children once the VaM Hub has answered, and until then how to get there. */
export const FreeOnlineGate = ({ search: { isOnline, result, error, isAsking, ask }, children }: { search: FreeAgainSearch; children: ReactNode }) => {
    if (isOnline === null) return null;
    if (isOnline && result) return <>{children}</>;
    if (isOnline && isAsking) {
        return <ScreenNotice Icon={Loader2} title="Asking the VaM Hub"><p>A large library can take a while the first time.</p></ScreenNotice>;
    }
    if (isOnline && error) return <HubTrouble error={error} onRetry={() => void ask()} />;
    return (
        <ScreenNotice Icon={DownloadCloud} title="Free up space">
            <p>YAVAM can show which healthy packages the VaM Hub offers for free. You could delete those and download them again when you need them.</p>
            <p className="text-muted">The Hub sees the names of packages that it lists itself, and no others.</p>
            {isOnline ? <Button onClick={() => void ask()}>Check the VaM Hub</Button> : <GoOnlineButton />}
        </ScreenNotice>
    );
};
