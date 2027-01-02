import { Eye, Loader2 } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { useIsReachable } from '../../services/connection';
import { useAuth } from '../auth/AuthContext';

const rowShape = 'shrink-0 flex items-center gap-2.5 min-h-11 mx-3 md:mx-6 mt-2 py-1 pl-4 pr-1.5 rounded-xl text-sm font-semibold';

/** What a browser on another device has to know all the time: that YAVAM does not answer, or that it may only look around. */
export const DeviceNotices = () => {
    const isReachable = useIsReachable();
    const { isGuest, openLoginModal } = useAuth();
    if (!isReachable) return (
        <div role="alert" className={`${rowShape} bg-warning/15 text-warning`}>
            <Loader2 size={17} className="shrink-0 animate-spin" />
            <span>No connection to YAVAM. Trying again…</span>
        </div>
    );
    if (!isGuest) return null;
    return (
        <div role="status" className={`${rowShape} bg-content/10 text-soft`}>
            <Eye size={17} className="shrink-0" />
            <span className="min-w-0 mr-auto">You are a guest: you can look, but not change anything.</span>
            <Button variant="secondary" size="sm" className="h-9" onClick={() => openLoginModal()}>Sign in</Button>
        </div>
    );
};
