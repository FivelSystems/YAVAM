import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';
import { Button } from '../../components/ui/Button';

interface GapPageProps {
    Icon: LucideIcon;
    title: string;
    /** Why there is no answer. */
    reason: string;
    onClear: () => void;
    /** Buttons that help to get one. */
    children?: ReactNode;
}

/** In place of the packages when a search asks for something nobody can know right now. */
export const GapPage = ({ Icon, title, reason, onClear, children }: GapPageProps) => (
    <div role="status" className="h-full flex flex-col items-center justify-center gap-3 p-4 text-center text-muted">
        <Icon size={48} className="mb-1 opacity-50" />
        <p className="font-display text-xl font-semibold text-content">{title}</p>
        <p className="text-sm max-w-md">{reason} YAVAM shows none instead of guessing.</p>
        <div className="flex flex-wrap justify-center gap-2">
            {children}
            <Button variant="secondary" onClick={onClear}>Clear search</Button>
        </div>
    </div>
);
