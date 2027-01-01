import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';

interface ScreenNoticeProps {
    Icon: LucideIcon;
    title: string;
    children: ReactNode;
}

/** Stands in for the content of a screen that has nothing to show. */
export const ScreenNotice = ({ Icon, title, children }: ScreenNoticeProps) => (
    <div role="status" className="h-full min-h-[240px] flex flex-col items-center justify-center gap-3 p-6 text-center text-soft">
        <Icon size={44} className="opacity-50" />
        <p className="font-display text-xl font-semibold text-content">{title}</p>
        <div className="max-w-md grid justify-items-center gap-4 text-sm">{children}</div>
    </div>
);
