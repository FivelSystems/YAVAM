import { useState } from 'react';
import { Unplug } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { useServerContext } from '../../../context/ServerContext';
import { Device, isConnected, listDevices, whoIsConnected } from '../../../services/devices';
import { SettingToggle } from './SettingRow';

/** Starts the web server, and asks before stopping it while somebody uses it. */
export const ServerSwitch = () => {
    const { isRunning, isSwitching, setRunning } = useServerContext();
    const [cutOff, setCutOff] = useState<Device[] | null>(null);

    const change = async (next: boolean) => {
        const connected = next ? [] : (await listDevices().catch(() => [])).filter(isConnected);
        if (connected.length > 0) setCutOff(connected);
        else await setRunning(next);
    };
    const keepRunning = () => setCutOff(null);
    const stop = () => {
        keepRunning();
        return setRunning(false);
    };

    return (
        <>
            <SettingToggle title="Run the web server" note="Lets other devices open your library in their browser: another computer, a tablet or a phone." checked={isRunning} onChange={change} disabled={isSwitching} />
            <Modal
                isOpen={cutOff !== null}
                onClose={keepRunning}
                title="Stop the web server?" Icon={Unplug} tone="warning"
                footer={
                    <>
                        <Button variant="secondary" onClick={keepRunning}>Keep it running</Button>
                        <Button variant="dangerFill" onClick={stop}>Stop the server</Button>
                    </>
                }
            >
                <div className="grid gap-3 text-sm text-soft">
                    <p className="text-content">{whoIsConnected(cutOff ?? [])} right now. Stopping it cuts them off, along with anything they are downloading.</p>
                    <p>YAVAM stays open on this computer. Paired devices can come back once you start the server again.</p>
                </div>
            </Modal>
        </>
    );
};
