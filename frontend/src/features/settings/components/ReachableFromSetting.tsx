import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { describeBackendError } from '../../../utils/passwordRules';
import { remoteAccessApi, RemoteAccess } from '../hooks/useRemoteAccess';
import { SettingError, SettingRow } from './SettingRow';

type Reach = 'all' | 'loopback' | 'specific';

const REACH_OPTIONS: { value: Reach; label: string }[] = [
    { value: 'all', label: 'My network' },
    { value: 'loopback', label: 'This computer' },
    { value: 'specific', label: 'One address' },
];
const REACH_NOTES: Record<Reach, string> = {
    all: 'Every device on your network can try to connect, also through a VPN such as Tailscale.',
    loopback: 'Only browsers on this computer can connect.',
    specific: 'Only through one network address of this computer.',
};

const reachOf = (address: string): Reach => {
    if (address === '' || address === 'all') return 'all';
    return address === 'loopback' ? 'loopback' : 'specific';
};

/** Which network addresses of this computer answer. */
export const ReachableFromSetting = ({ bindAddress, refresh }: { bindAddress: string; refresh: RemoteAccess['refresh'] }) => {
    const [reach, setReach] = useState(reachOf(bindAddress));
    const [address, setAddress] = useState(reachOf(bindAddress) === 'specific' ? bindAddress : '');
    const [error, setError] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        setReach(reachOf(bindAddress));
        if (reachOf(bindAddress) === 'specific') setAddress(bindAddress);
    }, [bindAddress]);

    const save = async (next: string) => {
        setIsSaving(true);
        setError('');
        try {
            await remoteAccessApi().SetServerBindAddress(next);
        } catch (failure) {
            setError(describeBackendError(failure));
            if (next !== address.trim()) setReach(reachOf(bindAddress));
        } finally {
            await refresh();
            setIsSaving(false);
        }
    };

    const choose = (next: Reach) => {
        if (isSaving) return;
        setReach(next);
        setError('');
        if (next !== 'specific') save(next);
    };

    return (
        <>
            <SettingRow title="Reachable from" note={REACH_NOTES[reach]} isWideOnPhones>
                <SegmentedControl ariaLabel="Reachable from" options={REACH_OPTIONS} value={reach} onChange={choose} />
            </SettingRow>
            {reach === 'specific' && (
                <form className="flex items-center justify-end gap-2" onSubmit={event => { event.preventDefault(); save(address.trim()); }}>
                    <Input aria-label="Address of this computer" placeholder="192.168.1.20" value={address} onChange={event => setAddress(event.target.value)} disabled={isSaving} className="font-mono" />
                    <Button type="submit" variant="secondary" loading={isSaving} disabled={!address.trim() || address.trim() === bindAddress}>Use it</Button>
                </form>
            )}
            {error && <SettingError>{error}</SettingError>}
        </>
    );
};
