import { Button } from '../../../components/ui/Button';
import { isHost } from '../../../services/host';
import { useDiscover } from '../DiscoverContext';

/** Lets YAVAM contact the VaM Hub. Only the computer that runs it can decide that. */
export const GoOnlineButton = () => {
    const { switchOnline } = useDiscover();
    return isHost() ? <Button onClick={() => void switchOnline(true)}>Go online</Button> : <p>Turn it on at the computer first.</p>;
};
