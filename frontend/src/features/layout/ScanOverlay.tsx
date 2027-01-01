import { RefreshCw } from 'lucide-react';
import Modal from '../../components/ui/Modal';

const stayOpen = () => undefined;

/** Covers the app until a stopped scan has really ended. */
export const ScanOverlay = ({ isCancelling }: { isCancelling: boolean }) => (
    <Modal isOpen={isCancelling} onClose={stayOpen} showCloseButton={false} size="sm" title="Stopping the scan…" Icon={RefreshCw}>
        <p className="text-sm text-soft">This only takes a moment.</p>
    </Modal>
);
