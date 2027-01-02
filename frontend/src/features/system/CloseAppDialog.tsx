import { useEffect, useState } from 'react';
import { Power } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { JobLine } from '../jobs/JobsCard';
import { useUnfinishedJobs } from '../jobs/BlockedNote';
import { useServerContext } from '../../context/ServerContext';
import { Device, isConnected, listDevices, whoIsConnected } from '../../services/devices';

const CLOSE_REQUESTED_EVENT = 'app:close-requested';

// @ts-ignore
const hostApi = () => window.go?.main?.App;

/** Asks before closing YAVAM while its web server runs or work is unfinished. The backend only asks for it then. */
export const CloseAppDialog = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [connected, setConnected] = useState<Device[]>([]);
    const { isRunning: isServerRunning } = useServerContext();
    const jobs = useUnfinishedJobs(isOpen);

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
            title="Close YAVAM?" Icon={Power}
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
                {jobs.length > 0 && (
                    <>
                        <p className="text-content">{jobs.length === 1 ? 'This is' : 'These are'} not finished. Closing YAVAM stops {jobs.length === 1 ? 'it' : 'them'}. What is done stays done.</p>
                        <ul className="grid gap-1.5">{jobs.map(job => <JobLine key={job.id} job={job} />)}</ul>
                    </>
                )}
                {isServerRunning && <p className="text-content">
                    {connected.length === 0
                        ? 'The web server is running, but no device is connected right now. Closing YAVAM stops the server too.'
                        : `The web server is running, and ${whoIsConnected(connected)}. Closing YAVAM stops the server and cuts them off, along with anything they are downloading.`}
                </p>}
                <p>In the background, YAVAM hides next to the clock and {isServerRunning ? 'the server keeps running' : 'the work goes on'}.</p>
            </div>
        </Modal>
    );
};
