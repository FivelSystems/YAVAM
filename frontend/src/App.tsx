import { HashRouter, Routes, Route } from 'react-router-dom';
import Dashboard from './Dashboard';
import LoginModal from './features/auth/LoginModal';
import { AuthProvider, useAuth } from './features/auth/AuthContext';
import { Loader2 } from 'lucide-react';

import { useSuspendMode } from './hooks/useSuspendMode';
import { AppearanceProvider } from './features/appearance/AppearanceContext';

function AppContent() {
    const { isLoginModalOpen, closeLoginModal, isLoginForced, isLoading, isAuthenticated, isGuest, loginMessage } = useAuth();
    const isSuspended = useSuspendMode();

    // While checking auth, show a simple loader
    if (isLoading) {
        return (
            <div className="h-screen w-screen bg-canvas flex items-center justify-center text-content">
                <Loader2 className="w-8 h-8 animate-spin text-accent-text" />
            </div>
        );
    }

    // Suspend Mode: Unmount everything
    if (isSuspended) {
        return <div className="h-screen w-screen bg-canvas" />;
    }

    return (
        <HashRouter>
            <Routes>
                {/* Dashboard is always rendered. Access control is handled by AuthContext (Modal) and Backend (401s) */}
                {/* Only render Dashboard if authenticated or guest, or on Desktop (setup/wails) */}
                {/* @ts-ignore */}
                <Route path="/" element={(isAuthenticated || isGuest || window.go) ? <Dashboard /> : <div className="h-screen w-screen bg-canvas" />} />
            </Routes>

            {/* Global Login Modal */}
            <LoginModal
                isOpen={isLoginModalOpen}
                onClose={closeLoginModal}
                force={isLoginForced}
                message={loginMessage}
            />
        </HashRouter>
    );
}

import { KeybindProvider } from './context/KeybindContext';

function App() {
    return (
        <AppearanceProvider>
            <AuthProvider>
                <KeybindProvider>
                    <AppContent />
                </KeybindProvider>
            </AuthProvider>
        </AppearanceProvider>
    );
}

export default App;
