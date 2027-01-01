import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { useToasts } from '../../../context/ToastContext';
import { SettingRow, SettingSection } from './SettingRow';
import { UpgradeModal } from '../../packages/UpgradeModal';
import { installUpdateAndRestart } from '../../../services/installUpdate';

type Channel = 'stable' | 'unstable';

const CHANNEL_LABEL: Record<Channel, string> = { stable: 'Stable', unstable: 'Unstable' };

const CHANNEL_OPTIONS = (['stable', 'unstable'] as const).map(value => ({ value, label: CHANNEL_LABEL[value] }));
const CHANNEL_NOTE: Record<Channel, string> = {
    stable: 'Tested releases, recommended for most people.',
    unstable: 'A new build every week, before it is fully tested. Expect bugs.',
};

const appApi = () => (window as any).go?.main?.App;

export function UpdatesSection({ onShowWhatsNew }: { onShowWhatsNew: () => void }) {
    const { addToast } = useToasts();
    const [channel, setChannel] = useState<Channel>('stable');
    const [currentVersion, setCurrentVersion] = useState('');
    const [checking, setChecking] = useState(false);

    // Confirmation dialog for a pending channel switch (null = closed).
    const [pending, setPending] = useState<Channel | null>(null);

    // Install prompt — reuses the app's UpgradeModal.
    const [installInfo, setInstallInfo] = useState<any>(null);
    const [installing, setInstalling] = useState(false);

    useEffect(() => {
        const a = appApi();
        if (!a) return;
        a.GetUpdateChannel?.().then((c: string) => setChannel(c === 'unstable' ? 'unstable' : 'stable')).catch(() => {});
        a.GetAppVersion?.().then((v: string) => setCurrentVersion(v)).catch(() => {});
    }, []);

    const requestSwitch = (target: Channel) => {
        if (target !== channel) setPending(target);
    };

    const confirmSwitch = async () => {
        const target = pending;
        setPending(null);
        if (!target) return;
        const a = appApi();
        if (!a) return;
        try {
            // 1. Persist the preference first — it sticks even if the user defers
            //    the install below.
            await a.SetUpdateChannel(target);
            setChannel(target);
            // 2. Offer the target channel's build (an upgrade to unstable, or a
            //    downgrade to stable). null means the head equals the running build.
            const info = await a.CheckChannel(target);
            if (info) setInstallInfo(info);
            else addToast(`You're on the ${CHANNEL_LABEL[target]} channel and up to date.`, 'success');
        } catch (e) {
            addToast('Could not switch channel: ' + e, 'error');
        }
    };

    const checkNow = async () => {
        const a = appApi();
        if (!a) return;
        setChecking(true);
        try {
            const info = await a.CheckForUpdates();
            if (info) setInstallInfo(info);
            else addToast('You are up to date.', 'success');
        } catch (e) {
            addToast('Update check failed: ' + e, 'error');
        } finally {
            setChecking(false);
        }
    };

    const doInstall = async () => {
        const a = appApi();
        if (!a || !installInfo) return;
        setInstalling(true);
        if (!await installUpdateAndRestart(a, installInfo.downloadUrl, addToast)) {
            setInstalling(false);
            setInstallInfo(null);
        }
    };

    // Capture the direction so the dialog text stays correct during the close
    // animation (when `pending` briefly becomes null).
    const toUnstable = pending === 'unstable';

    return (
        <SettingSection title="Updates">
            <SettingRow title={currentVersion ? `YAVAM ${currentVersion}` : 'YAVAM'} note="YAVAM also looks for updates when it starts." isWideOnPhones>
                <Button variant="secondary" onClick={onShowWhatsNew}>What’s new</Button>
                <Button variant="secondary" onClick={checkNow} loading={checking}>Check for updates</Button>
            </SettingRow>
            <SettingRow title="Which versions" note={CHANNEL_NOTE[channel]} isWideOnPhones>
                <SegmentedControl ariaLabel="Which versions" options={CHANNEL_OPTIONS} value={channel} onChange={requestSwitch} />
            </SettingRow>

            <Modal
                isOpen={pending !== null}
                onClose={() => setPending(null)}
                title={toUnstable ? 'Switch to the Unstable channel?' : 'Switch to the Stable channel?'} Icon={AlertTriangle} tone="warning"
                size="md"
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setPending(null)}>Cancel</Button>
                        <Button onClick={confirmSwitch}>{toUnstable ? 'Switch to Unstable' : 'Switch to Stable'}</Button>
                    </>
                }
            >
                <p className="text-sm text-soft leading-relaxed">
                    {toUnstable ? (
                        <>You'll receive <span className="text-warning">weekly in-development builds</span> that may contain bugs. Your data is safe, and you can switch back to Stable at any time.</>
                    ) : (
                        <>This installs the latest <span className="text-accent-text">stable release</span>, which may be an <span className="text-content">older version</span> than your current build. Your data is kept — any ratings or favourites added on newer builds reappear if you switch back to Unstable.</>
                    )}
                </p>
            </Modal>

            {/* Install prompt (shared component) */}
            <UpgradeModal
                open={installInfo !== null}
                version={installInfo?.version || 'Unknown'}
                onUpdate={doInstall}
                onCancel={() => setInstallInfo(null)}
                downloading={installing}
            />
        </SettingSection>
    );
}
