import { DownloadCloud } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { BlockedNote, useUnfinishedJobs } from '../jobs/BlockedNote';

interface UpgradeModalProps {
    open: boolean;
    version: string;
    onUpdate: () => void;
    onCancel: () => void;
    downloading: boolean;
}

export const UpgradeModal = ({ open, version, onUpdate, onCancel, downloading }: UpgradeModalProps) => {
    const jobs = useUnfinishedJobs(open);
    return (
        <Modal
            isOpen={open}
            onClose={() => { if (!downloading) onCancel(); }}
            showCloseButton={!downloading}
            title={downloading ? 'Updating…' : `YAVAM ${version} is ready`}
            Icon={DownloadCloud}
            footer={downloading ? undefined : (
                <>
                    <Button variant="secondary" onClick={onCancel}>Later</Button>
                    <Button onClick={onUpdate} disabled={jobs.length > 0}>Update and restart</Button>
                </>
            )}
        >
            <div className="grid gap-4 text-sm text-soft">
                {downloading ? (
                    <>
                        <div role="progressbar" aria-label="Downloading the update" className="h-2 rounded bg-raised overflow-hidden"><div className="h-full w-full bg-accent animate-pulse" /></div>
                        <p>Downloading. Please keep YAVAM open.</p>
                    </>
                ) : (
                    <>
                        <p>The update downloads now and YAVAM restarts by itself.</p>
                        <BlockedNote jobs={jobs} />
                    </>
                )}
            </div>
        </Modal>
    );
};
