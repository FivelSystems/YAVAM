import { useCallback, useEffect, useState } from 'react';
import { MonitorSmartphone, Unplug } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { useToasts } from '../../../context/ToastContext';
import { Device, isConnected, listDevices, nameOf } from '../../../services/devices';
import { describeBackendError } from '../../../utils/passwordRules';
import { SettingPanel } from './SettingRow';

const REFRESH_MS = 2000;

/** Devices that paired or signed in, and can be disconnected. */
export const DeviceList = () => {
    const { addToast } = useToasts();
    const [devices, setDevices] = useState<Device[]>([]);
    const [leaving, setLeaving] = useState<Device | null>(null);

    const refresh = useCallback(async () => {
        try {
            setDevices(await listDevices());
        } catch (error) {
            console.error('Failed to list devices:', error);
        }
    }, []);

    useEffect(() => {
        refresh();
        const timer = setInterval(refresh, REFRESH_MS);
        return () => clearInterval(timer);
    }, [refresh]);

    const disconnect = async ({ id }: Device) => {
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
                const name = nameOf(device);
                return (
                    <SettingPanel key={device.id}>
                        <MonitorSmartphone size={20} className="shrink-0 text-soft" />
                        <div className="flex-1 min-w-0">
                            <p className="truncate text-sm font-semibold text-content">{name}</p>
                            <p className="text-[13px] text-soft">{isConnected(device) ? 'Active now' : `Last seen ${new Date(device.lastSeenAt).toLocaleString()}`}</p>
                        </div>
                        <Button variant="danger" size="sm" aria-label={`Disconnect ${name}`} onClick={() => setLeaving(device)}>Disconnect…</Button>
                    </SettingPanel>
                );
            })}
            <Modal
                isOpen={leaving !== null}
                onClose={() => setLeaving(null)}
                title="Disconnect this device?" Icon={Unplug} tone="warning"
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
