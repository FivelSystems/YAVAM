import { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { getStoredToken, logout as serviceLogout } from '../../services/auth';
import { fetchFromHost, fetchWithAuth } from '../../services/api';
import { isAnsweredByYavam, useIsReachable } from '../../services/connection';

interface AuthContextType {
    isAuthenticated: boolean; // Has valid Admin Token
    isGuest: boolean;         // Has Public Access (Read Only)
    isLoading: boolean;

    // Modal Control
    isLoginModalOpen: boolean;
    isLoginForced: boolean;
    loginMessage?: string;
    openLoginModal: (force?: boolean, message?: string) => void;
    closeLoginModal: (token?: string) => void;

    // Actions
    logout: () => void;
    checkAuth: () => Promise<void>;
}

const SESSION_REVOKED_EVENT = 'auth:revoked';
const SESSION_CHECK_MS = 15_000;
const RECONNECT_CHECK_MS = 3_000;

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [isGuest, setIsGuest] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const isReachable = useIsReachable();
    const hasAccess = useRef(false);
    hasAccess.current = isAuthenticated || isGuest;

    const [isLoginModalOpen, setLoginModalOpenState] = useState(false);
    // Mirrors the state so handlers registered once on mount still see whether the modal is open.
    const isLoginModalOpenRef = useRef(false);
    const setIsLoginModalOpen = (open: boolean) => {
        isLoginModalOpenRef.current = open;
        setLoginModalOpenState(open);
    };
    const [isLoginForced, setIsLoginForcedState] = useState(false);
    const isLoginForcedRef = useRef(false);
    const setIsLoginForced = (isForced: boolean) => {
        isLoginForcedRef.current = isForced;
        setIsLoginForcedState(isForced);
    };
    const [loginMessage, setLoginMessage] = useState<string | undefined>(undefined);

    // Verify Token or Public Access
    const checkAuth = async (tokenOverride?: string) => {
        try {
            // @ts-ignore
            if (window.go) {
                // Desktop Mode: Always Authenticated as Owner
                setIsAuthenticated(true);
                setIsGuest(false);
                setIsLoginModalOpen(false);
                isLoginForced && setIsLoginForced(false); // Reset force if previously set
                return;
            }

            // 1. Check Token
            const token = tokenOverride ?? getStoredToken();
            if (token) {
                // Validate token with server to ensure it is still valid/not revoked
                // We must use a strictly protected endpoint that is NOT allowed for guests
                const res = await fetchWithAuth('/api/auth/verify');
                if (!isAnsweredByYavam(res) && hasAccess.current) return;
                if (res.ok) {
                    setIsAuthenticated(true);
                    setIsGuest(false);
                    setIsLoginModalOpen(false);
                    setIsLoginForced(false);
                } else if (res.status === 401) {
                    // Token invalid/expired/revoked. fetchWithAuth normally cleared it already.
                    if (getStoredToken()) serviceLogout();
                    setIsAuthenticated(false);
                    setIsGuest(false);
                    // If we have a token but it failed, it might be revoked. Open modal.
                    openLoginModal(true, "This device was signed out. Your search is still here.");
                } else {
                    // Server error, keep authenticated if token exists? Or risk it?
                    // Better to assume valid unless 401.
                    setIsAuthenticated(true);
                    setIsGuest(false);
                    setIsLoginModalOpen(false);
                }
            } else {
                setIsAuthenticated(false);

                // 2. Check Public Access
                // CRITICAL: Use native fetch, NOT fetchWithAuth.
                // If this returns 401, we just want to know it's private.
                // We DO NOT want to trigger the global logout interceptor (which calls cleanLogout -> checkAuth -> infinite loop).
                const res = await fetchFromHost('/api/config');
                if (!isAnsweredByYavam(res) && hasAccess.current) return;
                if (res.ok) {
                    const cfg = await res.json();
                    if (cfg.publicAccess) {
                        setIsGuest(true);
                        // A guest may have opened it to sign in.
                        if (isLoginForcedRef.current) setIsLoginModalOpen(false);
                    } else {
                        // Private + No Token -> Force Login
                        setIsGuest(false);
                        openLoginModal(true);
                    }
                } else {
                    // Server returned 401 (Private) or 500
                    // Just force login. Do not logout (loop).
                    setIsGuest(false);
                    openLoginModal(true);
                }
            }
        } catch (error) {
            // Losing the connection ends no session, and what is on screen stays useful.
            if (hasAccess.current) return;
            console.error("Auth Check Failed (Exception):", error);
            setIsAuthenticated(false);
            setIsGuest(false);
            openLoginModal(true);
        }
    };

    // 1. Initial Check & Event Listeners
    useEffect(() => {
        // Run check on mount
        const init = async () => {
            await checkAuth();
            setIsLoading(false);
        };
        init();

        // Listen for local logout events
        const handleLogout = () => {
            setIsAuthenticated(false);
            checkAuth();
        };
        window.addEventListener('auth:logout', handleLogout);

        return () => {
            window.removeEventListener('auth:logout', handleLogout);
        };
    }, []);

    // The server broadcasts revocations to every connected client without saying which
    // session ended, so each client re-verifies its own token instead of logging out blindly.
    useEffect(() => {
        if (window.go) return;

        const handleSessionRevoked = () => {
            if (getStoredToken()) checkAuth();
        };
        window.runtime?.EventsOn?.(SESSION_REVOKED_EVENT, handleSessionRevoked);

        return () => {
            window.runtime?.EventsOff?.(SESSION_REVOKED_EVENT, handleSessionRevoked);
        };
    }, []);

    // 2. Polling for Revocation (Only when active)
    useEffect(() => {
        if (!isAuthenticated && !isGuest && isReachable) return;

        const interval = setInterval(() => {
            checkAuth();
        }, isReachable ? SESSION_CHECK_MS : RECONNECT_CHECK_MS);

        return () => clearInterval(interval);
    }, [isAuthenticated, isGuest, isReachable]);

    const openLoginModal = (force = false, message?: string) => {
        if (isLoginModalOpenRef.current) {
            if (message) setLoginMessage(message);
            return;
        }
        setIsLoginForced(force);
        setLoginMessage(message);
        setIsLoginModalOpen(true);
    };

    const closeLoginModal = (token?: string) => {
        // If forced, cannot close unless we are authenticated or guest
        // Ideally the Modal component handles the "X" button logic based on force.
        // Here we just set state.
        setIsLoginModalOpen(false);
        // If we just logged in, we should re-check auth using the fresh token immediately
        checkAuth(token);
    };

    const logout = () => {
        serviceLogout();
        // checkAuth will be triggered by event listener
    };

    return (
        <AuthContext.Provider value={{
            isAuthenticated,
            isGuest,
            isLoading,
            isLoginModalOpen,
            isLoginForced,
            loginMessage,
            openLoginModal,
            closeLoginModal,
            logout,
            checkAuth
        }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}
