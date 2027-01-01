import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';

interface CleanupNoticeProps {
    Icon: LucideIcon;
    title: string;
    children: ReactNode;
}

/** Stands in for the findings when there is nothing to show. */
export const CleanupNotice = ({ Icon, title, children }: CleanupNoticeProps) => (
    <div role="status" className="h-full min-h-[240px] flex flex-col items-center justify-center gap-3 p-6 text-center text-gray-400">
        <Icon size={44} className="opacity-50" />
        <p className="text-lg font-semibold text-gray-300">{title}</p>
        <div className="max-w-md grid justify-items-center gap-4 text-sm">{children}</div>
    </div>
);
