import { useState } from 'react';
import { Copy, ExternalLink, Globe } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import Console from '../../../components/ui/Console';
import { useServerContext } from '../../../context/ServerContext';
import { useToasts } from '../../../context/ToastContext';
import { openExternalLink } from '../../../services/external-links';
import { describeBackendError } from '../../../utils/passwordRules';
import { DeviceList } from '../components/DeviceList';
import { NumberSetting } from '../components/NumberSetting';
import { PairDeviceDialog } from '../components/PairDeviceDialog';
import { ReachableFromSetting } from '../components/ReachableFromSetting';
import { SettingError, SettingPanel, SettingRow, SettingSection, SettingToggle, SettingWarning } from '../components/SettingRow';
import { remoteAccessApi, useRemoteAccess } from '../hooks/useRemoteAccess';

const MIN_PORT = 1;
const MAX_PORT = 65535;
const MAX_CHECK_SECONDS = 60;

const AddressPanel = ({ address }: { address: string }) => {
    const { addToast } = useToasts();
    const copy = () => navigator.clipboard.writeText(address)
        .then(() => addToast('Address copied', 'success'))
        .catch(() => addToast('The address could not be copied', 'error'));
    return (
        <SettingPanel>
            <Globe size={20} className="shrink-0 text-go" />
            <div className="flex-1 min-w-[12rem]">
                <p className="font-mono text-sm font-semibold text-content break-all select-all">{address}</p>
                <p className="text-[13px] text-soft">Open this address on your phone or tablet.</p>
            </div>
            <Button variant="secondary" size="sm" icon={<Copy size={14} />} onClick={copy}>Copy</Button>
            <Button variant="secondary" size="sm" icon={<ExternalLink size={14} />} onClick={() => openExternalLink(address)}>Open</Button>
        </SettingPanel>
    );
};

export const PhoneAccessSection = () => {
    const server = useServerContext();
    const { state, loadError, refresh } = useRemoteAccess();
    const [isPairing, setIsPairing] = useState(false);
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
            <SettingSection title="Phone access" note="Open your library on a phone, a tablet or another computer in your network.">
                <SettingToggle title="Let other devices connect" checked={server.isRunning} onChange={server.setRunning} disabled={server.isSwitching} />
                <SettingToggle title="Turn on when YAVAM starts" checked={server.startsWithApp} onChange={server.saveStartsWithApp} />
                {server.isRunning && <AddressPanel address={address} />}
                {state && !state.hasCustomPassword && <SettingWarning>Set a password first, under Security and data. Until then no other device can pair or sign in.</SettingWarning>}
                {server.isRunning && state?.hasCustomPassword && !isOnlyThisComputer && (
                    <SettingRow title="Add a device" note="With a code that works once, so you never type your password there.">
                        <Button onClick={() => setIsPairing(true)}>Pair a device…</Button>
                    </SettingRow>
                )}
            </SettingSection>

            <SettingSection title="Devices"><DeviceList /></SettingSection>

            <SettingSection title="Who can get in">
                {loadError && <SettingError>These settings could not be loaded: {loadError}</SettingError>}
                {state && (
                    <>
                        <ReachableFromSetting bindAddress={state.serverBindAddress} refresh={refresh} />
                        <SettingToggle
                            title="Allow the password on other devices"
                            note="The password is sent unencrypted over your network, so someone listening there could read it. Pairing is safer."
                            checked={state.allowRemotePasswordLogin} onChange={allowPassword} disabled={!state.hasCustomPassword} isRisky
                        />
                        {passwordError && <SettingError>{passwordError}</SettingError>}
                    </>
                )}
                <SettingToggle title="Let guests look around" note="Without signing in. Guests cannot change anything." checked={server.allowsGuests} onChange={server.saveAllowsGuests} isRisky />
                {server.allowsGuests && <SettingWarning>Anyone on your network can see your library without a password.</SettingWarning>}
            </SettingSection>

            <SettingSection title="Advanced">
                <NumberSetting
                    title="Port" note={server.isRunning ? 'Turn phone access off to change it.' : 'Change it only if another program uses the same one.'}
                    value={Number(server.port)} min={MIN_PORT} max={MAX_PORT} disabled={server.isRunning} onSave={port => server.savePort(String(port))}
                />
                <NumberSetting
                    title="Check signed-in devices every" note="How soon a disconnected device is locked out of an open page."
                    value={server.checkSeconds} min={1} max={MAX_CHECK_SECONDS} unit="sec" onSave={server.saveCheckSeconds}
                />
                <Console title="Activity" logs={server.log} onClear={server.clearLog} maxHeight="h-40" />
            </SettingSection>

            <PairDeviceDialog isOpen={isPairing} onClose={() => setIsPairing(false)} address={address} refresh={refresh} />
        </>
    );
};
