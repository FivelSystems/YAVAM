import React from 'react';
import ConfirmationModal from './ConfirmationModal';
import { useActionContext } from '../../context/ActionContext';

export const GlobalDialogs: React.FC = () => {
    const {
        collisionData, setCollisionData, handleConfirmCollision
    } = useActionContext();

    return (
        <>
            <ConfirmationModal
                isOpen={collisionData.open}
                onClose={() => setCollisionData({ open: false, pkg: null })}
                onConfirm={handleConfirmCollision}
                title="Package Collision"
                message={`A package with the same name already exists in the destination. Since versions match, would you like to merge/overwrite it?`}
                confirmText="Merge & Overwrite"
                confirmStyle="primary"
            />
        </>
    );
};
