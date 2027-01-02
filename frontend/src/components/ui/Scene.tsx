import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';

interface SceneProps {
    Icon: LucideIcon;
    title: string;
    children: ReactNode;
}

/** Fills a page that has nothing to show, and says what to do about it. */
export const Scene = ({ Icon, title, children }: SceneProps) => (
    <div className="h-full overflow-y-auto custom-scrollbar flex flex-col items-center gap-4 px-6 pb-8 pt-[clamp(1.75rem,11vh,7.5rem)] text-center text-sm text-soft">
        <span aria-hidden="true" className="w-36 h-36 md:w-44 md:h-44 mb-2 shrink-0 grid place-items-center rounded-3xl border-[3px] border-dashed border-line-strong bg-content/5"><Icon size={48} /></span>
        <h2 className="text-2xl font-semibold text-content">{title}</h2>
        {children}
    </div>
);
