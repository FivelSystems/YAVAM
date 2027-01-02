import { useEffect } from 'react';
import { MonitorSmartphone } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { usePairingCode } from '../hooks/usePairingCode';
import { RemoteAccess } from '../hooks/useRemoteAccess';
import { SettingError, SettingWarning } from './SettingRow';

const SECONDS_PER_MINUTE = 60;

const formatCountdown = (seconds: number) =>
    `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${String(seconds % SECONDS_PER_MINUTE).padStart(2, '0')}`;

const OUTCOME_TEXT = {
    expired: 'The code expired. Make a new one if you still need it.',
    used: 'The code was used or is no longer valid. A newly paired device shows up under Devices.',
};

interface PairDeviceDialogProps {
    address: string;
    refresh: RemoteAccess['refresh'];
    onClose: () => void;
}

const PairDevice = ({ address, refresh }: Omit<PairDeviceDialogProps, 'onClose'>) => {
    const { grant, secondsLeft, outcome, error, isCreating, create } = usePairingCode(refresh);
    useEffect(() => { create(); }, [create]);
    return (
        <div className="grid gap-4">
            <p className="text-sm text-soft">On the other device, open <b className="text-content break-all select-all">{address}</b> and enter this code.</p>
            {grant && (
                <div className="grid gap-1 justify-items-center rounded-2xl bg-canvas p-5">
                    <div aria-label="Pairing code" className="font-mono text-3xl sm:text-4xl font-bold tracking-widest text-content select-all">{grant.code}</div>
                    <p className="text-sm text-soft">Expires in {formatCountdown(secondsLeft)}</p>
                </div>
            )}
            {outcome && <p role="status" className="text-sm text-soft">{OUTCOME_TEXT[outcome]}</p>}
            {error && <SettingError>{error}</SettingError>}
            <SettingWarning>Anyone on your network who enters this code before it expires can open your library.</SettingWarning>
            <Button variant="secondary" loading={isCreating} onClick={create} className="justify-self-start">New code</Button>
        </div>
    );
};

export const PairDeviceDialog = ({ isOpen, onClose, ...pairing }: PairDeviceDialogProps & { isOpen: boolean }) => (
    <Modal isOpen={isOpen} onClose={onClose} isPersistent title="Pair a device" Icon={MonitorSmartphone} footer={<Button onClick={onClose}>Done</Button>}>
        <PairDevice {...pairing} />
    </Modal>
);
