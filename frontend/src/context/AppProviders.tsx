import { FC, ReactNode } from 'react';
import { AuthProvider } from '../features/auth/AuthContext';
import { KeybindProvider } from './KeybindContext';
import { ScreenProvider } from './ScreenContext';
import { ServerProvider } from './ServerContext';
import { LibraryProvider } from './LibraryContext';
import { PackageProvider } from './PackageContext';
import { FilterProvider } from './FilterContext';
import { SelectionProvider } from './SelectionContext';
import { ActionProvider } from './ActionContext';
import { ToastProvider } from './ToastContext';
import { JobsProvider } from './JobsContext';
import { DiscoverProvider } from '../features/discover/DiscoverContext';
import { PocketProvider } from '../features/pocket/PocketContext';
import { LibraryWindowProvider } from '../features/library-manager/LibraryWindowContext';

// Utility to flatten Provider nesting
// Reduces the list [A, B, C] into <A><B><C>{children}</C></B></A>
const combineProviders = (...components: FC<{ children: ReactNode }>[]): FC<{ children: ReactNode }> => {
    return components.reduce(
        (AccumulatedComponents, CurrentComponent) => {
            return ({ children }: { children: ReactNode }) => {
                return (
                    <AccumulatedComponents>
                        <CurrentComponent>{children}</CurrentComponent>
                    </AccumulatedComponents>
                );
            };
        },
        ({ children }) => <>{children}</>
    );
};

export const AppProviders = combineProviders(
    AuthProvider,
    ToastProvider,     // Level 1: Must be before Server/Action/Package
    KeybindProvider,   // Level 1: Must be before Dashboard listeners
    ScreenProvider,    // Level 1: The open screen decides which shortcuts apply
    ServerProvider,    // Level 2: Core Config
    LibraryProvider,
    LibraryWindowProvider,
    PackageProvider,   // Level 2: Data
    JobsProvider,
    PocketProvider,
    DiscoverProvider,
    FilterProvider,    // Level 3: UI State
    SelectionProvider,
    ActionProvider     // Level 4: Ops (Depend on everything)
);
