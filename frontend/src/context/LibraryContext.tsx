import React, { createContext, useCallback, useContext } from 'react';
import { useLibrary } from '../hooks/useLibrary';
import { useToasts } from './ToastContext';

type LibraryContextType = ReturnType<typeof useLibrary>;

const LibraryContext = createContext<LibraryContextType | undefined>(undefined);

export const LibraryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { addToast } = useToasts();
    const notifyError = useCallback((message: string) => { addToast(message, 'error'); }, [addToast]);
    return <LibraryContext.Provider value={useLibrary({ notifyError })}>{children}</LibraryContext.Provider>;
};

export const useLibraryContext = () => {
    const context = useContext(LibraryContext);
    if (!context) throw new Error("useLibraryContext must be used within LibraryProvider");
    return context;
};
