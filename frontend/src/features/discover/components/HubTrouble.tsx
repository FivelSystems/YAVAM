import { CloudOff } from 'lucide-react';
import { ScreenNotice } from '../../../components/common/ScreenNotice';
import { Button } from '../../../components/ui/Button';
import { isHubDown } from '../../../services/discover';
import { describeBackendError } from '../../../utils/passwordRules';

/** Says that the VaM Hub did not answer, or why else looking online failed. */
export const HubTrouble = ({ error, onRetry }: { error: unknown; onRetry: () => void }) => (
    <ScreenNotice Icon={CloudOff} title={isHubDown(error) ? 'The VaM Hub isn’t answering' : 'This did not work'}>
        <p>{isHubDown(error) ? 'Check your connection, or try again in a while. Your own library works as always.' : describeBackendError(error)}</p>
        <Button onClick={onRetry}>Try again</Button>
    </ScreenNotice>
);
