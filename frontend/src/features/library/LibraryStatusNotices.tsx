import React from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Button } from '../../components/ui/Button';

interface ErrorBannerProps {
    message: string;
    actionLabel?: string;
    onAction?: () => void;
}

export const ErrorBanner: React.FC<ErrorBannerProps> = ({ message, actionLabel, onAction }) => (
    <div role="alert" className="mx-3 md:mx-6 mb-2 rounded-xl bg-danger/15 p-3 flex flex-col sm:flex-row items-center justify-center text-danger gap-3 shrink-0 text-center">
        <span className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span className="font-medium">{message}</span>
        </span>
        {actionLabel && onAction && (
            <Button variant="danger" size="md" className="min-h-11 w-full sm:w-auto" onClick={onAction}>
                {actionLabel}
            </Button>
        )}
    </div>
);

/** Stands in for the grid while what belongs there is still on its way. */
export const LoadingNotice: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div role="status" className="h-full flex flex-col items-center justify-center gap-3 text-soft p-4 text-center">
        <Loader2 className="w-8 h-8 animate-spin" />
        <p className="text-sm">{children}</p>
    </div>
);

