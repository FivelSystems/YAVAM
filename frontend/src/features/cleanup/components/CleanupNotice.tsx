import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';

interface CleanupNoticeProps {
    Icon: LucideIcon;
    title: string;
    children: ReactNode;
}

/** Stands in for the findings when there is nothing to show. */
export const CleanupNotice = ({ Icon, title, children }: CleanupNoticeProps) => (
    <div role="status" className="h-full min-h-[240px] flex flex-col items-center justify-center gap-3 p-6 text-center text-soft">
        <Icon size={44} className="opacity-50" />
        <p className="font-display text-xl font-semibold text-content">{title}</p>
        <div className="max-w-md grid justify-items-center gap-4 text-sm">{children}</div>
    </div>
);
