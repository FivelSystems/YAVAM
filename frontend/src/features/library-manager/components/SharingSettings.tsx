import { ReactNode, useState } from 'react';
import { KeyRound } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { useLibraryContext } from '../../../context/LibraryContext';
import { useServerContext } from '../../../context/ServerContext';
import { Library } from '../../../types';
import { SettingRow, SettingToggle } from '../../settings/components/SettingRow';
import { describeSharing } from '../describeSharing';

const MAX_BUNDLE = 999;

const Nested = ({ children }: { children: ReactNode }) => <div className="grid gap-2 rounded-2xl bg-content/5 px-4 py-2.5">{children}</div>;

const BundleLimit = ({ limit, onChange }: { limit: number; onChange: (limit: number) => void }) => {
    const [typed, setTyped] = useState(String(limit));
    const save = () => {
        const next = Math.min(MAX_BUNDLE, Math.max(1, Math.round(Number(typed)) || 1));
        setTyped(String(next));
        if (next !== limit) onChange(next);
    };
    return (
        <SettingRow title="Packages per download">
            <Input type="number" min={1} max={MAX_BUNDLE} aria-label="Packages per download" value={typed} onChange={e => setTyped(e.target.value)} onBlur={save} className="!w-24" />
        </SettingRow>
    );
};

interface SharingSettingsProps {
    library: Library;
    onSetPassword: () => void;
}

/** What signed-in devices may do with one library. This computer is never limited. */
export const SharingSettings = ({ library, onSetPassword }: SharingSettingsProps) => {
    const { changeLibrary } = useLibraryContext();
    const { isRunning } = useServerContext();
    const change = (patch: Partial<Library>) => { void changeLibrary(library.path, patch); };
    const { isVisible, isLocked, hasPassword, canEdit, canDownload, canDownloadMany, hasBundleLimit, bundleLimit, bundleCountsDependencies } = library;
    const opensWith = hasPassword ? 'Other devices need its password to open it' : 'Other devices have to sign in again to open it';

    return (
        <section aria-label="On other devices" className="grid gap-3">
            <h3 className="text-base font-semibold text-content">On other devices</h3>
            {!isRunning && <p className="text-sm text-soft">The web server is off, so nothing can connect right now. These settings apply when you turn it on.</p>}
            <p aria-live="polite" className="rounded-2xl bg-content/5 px-5 py-3.5 font-display text-[15px] leading-[22px] font-medium text-content">{describeSharing(library)}</p>
            <SettingToggle title="Show this library" note="When off, no other device can see it, whoever is signed in" checked={isVisible} onChange={next => change({ isVisible: next })} />
            {isVisible && (
                <>
                    <SettingToggle title="Lock this library" note={`${opensWith}. This computer never asks`} checked={isLocked} onChange={next => change({ isLocked: next })} />
                    {isLocked && (
                        <Nested>
                            <SettingRow
                                title={hasPassword ? 'Its own password' : 'Opens with a pairing code or a fresh sign-in'}
                                note={hasPassword ? 'You can share it without giving away your main password' : 'The same way a device signs in'}
                            >
                                <Button variant="secondary" icon={<KeyRound size={15} />} onClick={onSetPassword}>{hasPassword ? 'Change…' : 'Set its own…'}</Button>
                            </SettingRow>
                        </Nested>
                    )}
                    <SettingToggle title="Make changes" note="Scan, enable, disable, add, install and delete packages" checked={canEdit} onChange={next => change({ canEdit: next })} />
                    <SettingToggle title="Download packages" checked={canDownload} onChange={next => change({ canDownload: next })} />
                    <SettingToggle title="Download many at once" note="As one ZIP file" checked={canDownload && canDownloadMany} disabled={!canDownload} onChange={next => change({ canDownloadMany: next })} />
                    {canDownload && canDownloadMany && (
                        <Nested>
                            <SettingToggle title="Limit the size of a download" checked={hasBundleLimit} onChange={next => change({ hasBundleLimit: next })} />
                            {hasBundleLimit && (
                                <>
                                    <BundleLimit limit={bundleLimit} onChange={next => change({ bundleLimit: next })} />
                                    <SettingToggle title="Count dependencies too" checked={bundleCountsDependencies} onChange={next => change({ bundleCountsDependencies: next })} />
                                </>
                            )}
                        </Nested>
                    )}
                </>
            )}
        </section>
    );
};
