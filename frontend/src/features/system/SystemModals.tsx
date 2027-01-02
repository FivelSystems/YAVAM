import React from 'react';
import { UpgradeModal } from '../packages/UpgradeModal';
import { WhatsNewModal } from '../../components/modals/WhatsNewModal';

interface SystemModalsProps {
    showUpdateModal: boolean;
    setShowUpdateModal: (val: boolean) => void;
    updateInfo: any;
    isUpdating: boolean;
    handleUpdate: () => void;
    whatsNew: { open: boolean; content: string; version: string };
    setWhatsNew: (val: { open: boolean; content: string; version: string }) => void;
}

export const SystemModals: React.FC<SystemModalsProps> = ({
    showUpdateModal, setShowUpdateModal, updateInfo, isUpdating, handleUpdate,
    whatsNew, setWhatsNew,
}) => {
    return (
        <>
            {/* Upgrade Modal */}
            <UpgradeModal
                open={showUpdateModal && !whatsNew.open}
                version={updateInfo?.version || "Unknown"}
                onUpdate={handleUpdate}
                onCancel={() => setShowUpdateModal(false)}
                downloading={isUpdating}
            />

            {/* What's New Modal */}
            <WhatsNewModal
                isOpen={whatsNew.open}
                onClose={() => {
                    setWhatsNew({ ...whatsNew, open: false });
                    if (window.go) {
                        // @ts-ignore
                        window.go.main.App.SetLastSeenVersion(whatsNew.version);
                    }
                }}
                content={whatsNew.content}
                version={whatsNew.version}
            />
        </>
    );
};
