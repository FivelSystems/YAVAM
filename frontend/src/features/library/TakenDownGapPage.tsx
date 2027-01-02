import { CloudOff } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { usePackageContext } from '../../context/PackageContext';
import { tryHubAgain } from '../../services/discover';
import { isHost } from '../../services/host';
import { TakenDownGap } from '../../services/takenDown';
import { useDiscover } from '../discover/DiscoverContext';
import { GapPage } from './GapPage';

const TEXTS: Record<Exclude<TakenDownGap, ''>, { title: string; reason: string }> = {
    off: { title: 'Looking online is turned off', reason: 'Only the VaM Hub can tell which packages it no longer has.' },
    checking: { title: 'Checking the VaM Hub', reason: 'YAVAM is comparing your packages with it. This can take a minute.' },
    unreachable: { title: 'The VaM Hub is not answering', reason: 'Without an answer nobody can say what was taken down.' },
    unknown: { title: 'YAVAM can’t say what was taken down', reason: 'There is no answer about it on this device right now.' },
};

/** In place of the packages when a search asks for taken down ones and nobody can know. */
export const TakenDownGapPage = ({ onClear }: { onClear: () => void }) => {
    const { takenDownGap, askTakenDownAgain } = usePackageContext();
    const { switchOnline } = useDiscover();
    if (!takenDownGap) return null;
    const tryAgain = () => void tryHubAgain().then(askTakenDownAgain);
    return (
        <GapPage Icon={CloudOff} {...TEXTS[takenDownGap]} onClear={onClear}>
            {takenDownGap === 'off' && isHost() && <Button onClick={() => void switchOnline(true)}>Look online</Button>}
            {takenDownGap === 'unreachable' && <Button onClick={tryAgain}>Try again</Button>}
        </GapPage>
    );
};
