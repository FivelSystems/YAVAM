import React from 'react';
import { UpgradeModal } from '../packages/UpgradeModal';
import { WhatsNewModal } from '../../components/modals/WhatsNewModal';
import { OptimizationModal } from '../settings/OptimizationModal';
import { OptimizationProgressModal } from '../settings/OptimizationProgressModal';
import { useActionContext } from '../../context/ActionContext';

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
    const {
        optimizationData, setOptimizationData, handleConfirmOptimization,
        optimizationProgress, setOptimizationProgress
    } = useActionContext();

    return (
        <>
            {/* Upgrade Modal */}
            <UpgradeModal
                open={showUpdateModal}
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

            {/* Optimization Modals (From Context) */}
            <OptimizationModal
                isOpen={optimizationData.open}
                onClose={() => setOptimizationData({ ...optimizationData, open: false })}
                mergePlan={optimizationData.mergePlan}
                resolveGroups={optimizationData.resolveGroups}
                onConfirm={handleConfirmOptimization}
            />

            <OptimizationProgressModal
                isOpen={optimizationProgress.open}
                onClose={() => setOptimizationProgress({ ...optimizationProgress, open: false })}
                current={optimizationProgress.current}
                total={optimizationProgress.total}
                currentFile={optimizationProgress.currentFile}
                spaceSaved={optimizationProgress.spaceSaved}
                completed={optimizationProgress.completed}
                errors={optimizationProgress.errors}
            />
        </>
    );
};
