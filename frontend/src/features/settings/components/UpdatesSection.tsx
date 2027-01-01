import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { AlertTriangle, RefreshCw, ShieldCheck } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { HTMLMotionProps } from 'framer-motion';
import Modal from '../../../components/ui/Modal';
import { SettingGroup } from './SettingGroup';
import { UpgradeModal } from '../../packages/UpgradeModal';
import { installUpdateAndRestart } from '../../../services/installUpdate';

type Channel = 'stable' | 'unstable';
type ToastFn = (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;

const CHANNEL_LABEL: Record<Channel, string> = { stable: 'Stable', unstable: 'Unstable' };

interface UpdatesSectionProps {
    addToast: ToastFn;
    variants?: HTMLMotionProps<'div'>['variants'];
}

// Runtime Wails bindings. We deliberately go through window.go (rather than the
// generated TS module) to match the rest of the codebase and avoid regenerating
// bindings for the new App methods.
const appApi = () => (window as any).go?.main?.App;

export function UpdatesSection({ addToast, variants }: UpdatesSectionProps) {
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
        <SettingGroup title="Updates" variants={variants} tooltip="Choose how YAVAM updates. Stable is recommended; Unstable delivers weekly in-development builds that may contain bugs.">
            <div className="px-1 py-1 space-y-4">
                {/* Channel selector */}
                <div className="space-y-2">
                    <div className="inline-flex rounded-xl bg-content/5 p-1">
                        {(['stable', 'unstable'] as Channel[]).map((c) => (
                            <button
                                key={c}
                                onClick={() => requestSwitch(c)}
                                className={clsx(
                                    'px-4 py-1.5 text-sm rounded-xl transition-colors flex items-center gap-1.5 font-medium',
                                    channel === c
                                        ? c === 'unstable'
                                            ? 'bg-warning text-status-ink shadow'
                                            : 'bg-accent text-accent-ink shadow'
                                        : 'text-soft hover:text-content'
                                )}
                            >
                                {c === 'unstable' ? <AlertTriangle size={13} /> : <ShieldCheck size={13} />}
                                {CHANNEL_LABEL[c]}
                            </button>
                        ))}
                    </div>
                    <p className="text-xs text-muted">
                        {channel === 'unstable'
                            ? 'Weekly in-development builds. Expect bugs — switch back to Stable anytime.'
                            : 'Tested releases, recommended for most users.'}
                    </p>
                </div>

                {/* Status + manual check */}
                <div className="flex items-center justify-between gap-4 pt-1">
                    <div className="text-xs text-muted font-mono">
                        Current build: <span className="text-soft">v{currentVersion || '—'}</span>
                        <span className="mx-2 text-muted">·</span>
                        Channel: <span className="text-soft">{CHANNEL_LABEL[channel]}</span>
                    </div>
                    <button
                        onClick={checkNow}
                        disabled={checking}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-content/10 text-content hover:bg-content/15 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                        <RefreshCw size={13} className={checking ? 'animate-spin' : ''} />
                        {checking ? 'Checking…' : 'Check now'}
                    </button>
                </div>
            </div>

            {/* Switch confirmation */}
            <Modal
                isOpen={pending !== null}
                onClose={() => setPending(null)}
                title={toUnstable ? 'Switch to the Unstable channel?' : 'Switch to the Stable channel?'}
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
        </SettingGroup>
    );
}
