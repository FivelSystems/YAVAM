import { useCallback, useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { useToasts } from '../../../context/ToastContext';
import { describeBackendError } from '../../../utils/passwordRules';
import { SettingPanel } from './SettingRow';

const REFRESH_MS = 2000;

interface DeviceSession {
    id: string;
    deviceName: string;
    createdAt: string;
    /** YAVAM's own session on this computer. */
    isSystem: boolean;
}

/** Devices that paired or signed in, and can be disconnected. */
export const DeviceList = () => {
    const { addToast } = useToasts();
    const [devices, setDevices] = useState<DeviceSession[]>([]);
    const [leaving, setLeaving] = useState<DeviceSession | null>(null);

    const refresh = useCallback(async () => {
        try {
            // @ts-ignore
            const sessions: DeviceSession[] | null = await window.go.main.App.ListSessions();
            setDevices((sessions ?? []).filter(({ isSystem }) => !isSystem));
        } catch (error) {
            console.error('Failed to list devices:', error);
        }
    }, []);

    useEffect(() => {
        refresh();
        const timer = setInterval(refresh, REFRESH_MS);
        return () => clearInterval(timer);
    }, [refresh]);

    const disconnect = async ({ id }: DeviceSession) => {
        setLeaving(null);
        try {
            // @ts-ignore
            await window.go.main.App.RevokeSession(id);
        } catch (error) {
            addToast(`The device was not disconnected: ${describeBackendError(error)}`, 'error');
        }
        await refresh();
    };

    return (
        <>
            {devices.length === 0 && <p className="text-sm text-soft">No other device is signed in.</p>}
            {devices.map(device => {
                const name = device.deviceName || 'Unknown device';
                return (
                    <SettingPanel key={device.id}>
                        <Smartphone size={20} className="shrink-0 text-soft" />
                        <div className="flex-1 min-w-0">
                            <p className="truncate text-sm font-semibold text-content">{name}</p>
                            <p className="text-[13px] text-soft">Since {new Date(device.createdAt).toLocaleString()}</p>
                        </div>
                        <Button variant="danger" size="sm" aria-label={`Disconnect ${name}`} onClick={() => setLeaving(device)}>Disconnect…</Button>
                    </SettingPanel>
                );
            })}
            <Modal
                isOpen={leaving !== null}
                onClose={() => setLeaving(null)}
                title="Disconnect this device?"
                size="sm"
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setLeaving(null)}>Cancel</Button>
                        <Button variant="dangerFill" onClick={() => leaving && disconnect(leaving)}>Disconnect</Button>
                    </>
                }
            >
                <p className="text-sm text-soft">It has to pair or sign in again to come back.</p>
            </Modal>
        </>
    );
};
