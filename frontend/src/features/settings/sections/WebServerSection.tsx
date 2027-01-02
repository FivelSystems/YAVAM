import { useState } from 'react';
import { ChevronDown, Copy, ExternalLink, MonitorSmartphone } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { useServerContext } from '../../../context/ServerContext';
import { useToasts } from '../../../context/ToastContext';
import { PrivacySettings } from '../../../hooks/usePrivacySettings';
import { openExternalLink } from '../../../services/external-links';
import { describeBackendError } from '../../../utils/passwordRules';
import { ActivityList } from '../components/ActivityList';
import { AllowedNamesSetting } from '../components/AllowedNamesSetting';
import { DeviceList } from '../components/DeviceList';
import { NumberSetting } from '../components/NumberSetting';
import { PairDeviceDialog } from '../components/PairDeviceDialog';
import { PasswordSetting } from '../components/PasswordSetting';
import { ReachableFromSetting } from '../components/ReachableFromSetting';
import { ServerSwitch } from '../components/ServerSwitch';
import { SettingError, SettingPanel, SettingSection, SettingToggle, SettingWarning } from '../components/SettingRow';
import { remoteAccessApi, useRemoteAccess } from '../hooks/useRemoteAccess';

const MIN_PORT = 1;
const MAX_PORT = 65535;

const AddressPanel = ({ address, onPair }: { address: string; onPair?: () => void }) => {
    const { addToast } = useToasts();
    const copy = () => navigator.clipboard.writeText(address)
        .then(() => addToast('Address copied', 'success'))
        .catch(() => addToast('The address could not be copied', 'error'));
    return (
        <SettingPanel>
            <MonitorSmartphone size={20} className="shrink-0 text-soft" />
            <div className="flex-1 min-w-[12rem]">
                <p className="text-[13px] text-soft">Open this on the other device</p>
                <p className="font-mono text-sm font-semibold text-content break-all select-all">{address}</p>
            </div>
            <Button variant="secondary" size="sm" icon={<Copy size={14} />} onClick={copy}>Copy</Button>
            <Button variant="secondary" size="sm" icon={<ExternalLink size={14} />} onClick={() => openExternalLink(address)}>Open</Button>
            {onPair && <Button size="sm" onClick={onPair}>Pair a device…</Button>}
        </SettingPanel>
    );
};

interface WebServerSectionProps {
    privacy: PrivacySettings;
    /** Unfolds the advanced settings, for a search that leads to one of them. */
    showsAdvanced?: boolean;
}

export const WebServerSection = ({ privacy, showsAdvanced = false }: WebServerSectionProps) => {
    const server = useServerContext();
    const { state, loadError, refresh } = useRemoteAccess();
    const [isPairing, setIsPairing] = useState(false);
    const [isUnfolded, setIsUnfolded] = useState(false);
    const [passwordError, setPasswordError] = useState('');

    const isOnlyThisComputer = state?.serverBindAddress === 'loopback';
    const hasOwnAddress = state && !['', 'all', 'loopback'].includes(state.serverBindAddress);
    const host = isOnlyThisComputer ? 'localhost' : hasOwnAddress ? state.serverBindAddress : server.localIP;
    const address = `http://${host}:${server.port}`;

    const allowPassword = async (allowed: boolean) => {
        setPasswordError('');
        try {
            await remoteAccessApi().SetAllowRemotePasswordLogin(allowed);
        } catch (error) {
            setPasswordError(describeBackendError(error));
        }
        await refresh();
    };

    return (
        <>
            <SettingSection title="Web server">
                <ServerSwitch />
                {server.isRunning && (
                    <>
                        <AddressPanel address={address} onPair={state?.hasCustomPassword && !isOnlyThisComputer ? () => setIsPairing(true) : undefined} />
                        <SettingToggle title="Start it together with YAVAM" checked={server.startsWithApp} onChange={server.saveStartsWithApp} />
                    </>
                )}
                {state && !state.hasCustomPassword && <SettingWarning>Set a password first, under Who can get in. Until then no other device can pair or sign in.</SettingWarning>}
            </SettingSection>

            {server.isRunning && <SettingSection title="Devices"><DeviceList /></SettingSection>}
            <SettingSection title="Activity"><ActivityList privacy={privacy} /></SettingSection>

            <SettingSection title="Who can get in">
                {loadError && <SettingError>These settings could not be loaded: {loadError}</SettingError>}
                {state && (
                    <>
                        <PasswordSetting hasPassword={state.hasCustomPassword} onChanged={refresh} />
                        <ReachableFromSetting bindAddress={state.serverBindAddress} refresh={refresh} />
                        <AllowedNamesSetting names={state.allowedNames} refusedName={state.refusedName} refresh={refresh} />
                        <SettingToggle
                            title="Allow the password on other devices"
                            note="It is sent unencrypted over your network, so someone listening there could read it. Pairing with a code is safer."
                            checked={state.allowRemotePasswordLogin} onChange={allowPassword} disabled={!state.hasCustomPassword} isRisky
                        />
                        {passwordError && <SettingError>{passwordError}</SettingError>}
                    </>
                )}
                <SettingToggle title="Let guests look around" note="No password or code needed." checked={server.allowsGuests} onChange={server.saveAllowsGuests} isRisky />
                {server.allowsGuests && <SettingWarning><b>Anyone on your network can see your library.</b> They still cannot enable, install or delete anything.</SettingWarning>}
            </SettingSection>

            {isUnfolded || showsAdvanced ? (
                <SettingSection title="Advanced">
                    <NumberSetting
                        title="Port" note={`Change it only if another program uses this one.${server.isRunning ? ' Other devices then need the new address.' : ''}`}
                        value={Number(server.port)} min={MIN_PORT} max={MAX_PORT} onSave={port => server.savePort(String(port))}
                    />
                </SettingSection>
            ) : (
                <Button variant="ghost" icon={<ChevronDown size={16} />} onClick={() => setIsUnfolded(true)}>Advanced</Button>
            )}

            <PairDeviceDialog isOpen={isPairing} onClose={() => setIsPairing(false)} address={address} refresh={refresh} />
        </>
    );
};
