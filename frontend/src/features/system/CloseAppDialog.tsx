import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { Device, isConnected, listDevices, whoIsConnected } from '../../services/devices';

const CLOSE_REQUESTED_EVENT = 'app:close-requested';

// @ts-ignore
const hostApi = () => window.go?.main?.App;

/** Asks before closing YAVAM while its web server runs. The backend only asks for it then. */
export const CloseAppDialog = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [connected, setConnected] = useState<Device[]>([]);

    useEffect(() => {
        if (!hostApi()) return;
        // @ts-ignore
        const stopListening = window.runtime?.EventsOn?.(CLOSE_REQUESTED_EVENT, () => {
            setIsOpen(true);
            listDevices().then(devices => setConnected(devices.filter(isConnected))).catch(() => setConnected([]));
        });
        hostApi().SetCanAskBeforeClosing?.(true);
        return () => {
            hostApi()?.SetCanAskBeforeClosing?.(false);
            if (typeof stopListening === 'function') stopListening();
        };
    }, []);

    const close = () => setIsOpen(false);
    const keepRunning = () => {
        close();
        hostApi().HideToTray();
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={close}
            title="Close YAVAM?"
            size="lg"
            footer={
                <div className="flex flex-wrap justify-end gap-3">
                    <Button variant="secondary" onClick={close}>Cancel</Button>
                    <Button variant="secondary" onClick={keepRunning}>Keep running in the background</Button>
                    <Button onClick={() => hostApi().QuitApp()}>Close YAVAM</Button>
                </div>
            }
        >
            <div className="grid gap-3 text-sm text-soft">
                <p className="text-content">
                    {connected.length === 0
                        ? 'The web server is running, but no device is connected right now. Closing YAVAM stops the server too.'
                        : `The web server is running, and ${whoIsConnected(connected)}. Closing YAVAM stops the server and cuts them off, along with anything they are downloading.`}
                </p>
                <p>In the background, YAVAM hides next to the clock and the server keeps running.</p>
            </div>
        </Modal>
    );
};
