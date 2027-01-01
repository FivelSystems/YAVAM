import React, { createContext, useContext } from 'react';
import { usePackageActions } from '../hooks/usePackageActions';
import { useLibraryContext } from './LibraryContext';
import { usePackageContext } from './PackageContext';
import { useSelectionContext } from './SelectionContext';
import { useToasts } from './ToastContext';

const ActionContext = createContext<ReturnType<typeof usePackageActions> | undefined>(undefined);

/** Small actions that happen at once. Everything that reaches several files goes through the pocket window instead. */
export const ActionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { setPackages } = usePackageContext();
    const { setSelectedIds, setSelectedPackage } = useSelectionContext();
    const { libraryOf } = useLibraryContext();
    const { addToast } = useToasts();
    const actions = usePackageActions({ setPackages, libraryOf, setSelectedIds, setSelectedPackage, addToast });
    return <ActionContext.Provider value={actions}>{children}</ActionContext.Provider>;
};

export const useActionContext = () => {
    const context = useContext(ActionContext);
    if (!context) throw new Error("useActionContext must be used within ActionProvider");
    return context;
};
