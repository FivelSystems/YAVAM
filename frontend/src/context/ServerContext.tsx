import React, { createContext, useContext } from 'react';
import { useServer } from '../hooks/useServer';
import { useToasts } from './ToastContext';

type ServerContextType = ReturnType<typeof useServer>;

const ServerContext = createContext<ServerContextType | undefined>(undefined);

export const ServerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { addToast } = useToasts();
    const server = useServer(addToast);
    return <ServerContext.Provider value={server}>{children}</ServerContext.Provider>;
};

export const useServerContext = () => {
    const context = useContext(ServerContext);
    if (!context) throw new Error('useServerContext must be used within ServerProvider');
    return context;
};
