import { ReactNode, useEffect, useState } from 'react';
import clsx from 'clsx';
import { Copy, Minus, Pin, Square, X } from 'lucide-react';
import { WindowIsMaximised, WindowMinimise, WindowToggleMaximise, Quit } from '../../wailsjs/runtime/runtime';
import { Logo } from './Logo';

interface WindowButtonProps {
    label: string;
    onClick: () => void;
    className?: string;
    isPressed?: boolean;
    children: ReactNode;
}

const WindowButton = ({ label, onClick, className, isPressed, children }: WindowButtonProps) => (
    <button
        onClick={onClick}
        aria-label={label}
        aria-pressed={isPressed}
        title={label}
        className={clsx(
            'w-[34px] h-[30px] shrink-0 grid place-items-center rounded-lg transition duration-200 ease-spring active:scale-90 focus-visible:-outline-offset-2',
            className ?? 'text-soft hover:text-content hover:bg-content/10',
        )}
    >
        {children}
    </button>
);

/** Windows can also be maximised by dragging or with the keyboard, so the window itself is asked. */
const useIsMaximised = (isDesktop: boolean) => {
    const [isMaximised, setIsMaximised] = useState(false);
    useEffect(() => {
        if (!isDesktop) return;
        const update = () => { WindowIsMaximised().then(setIsMaximised).catch(() => setIsMaximised(false)); };
        update();
        window.addEventListener('resize', update);
        return () => window.removeEventListener('resize', update);
    }, [isDesktop]);
    return isMaximised;
};

/** The top edge of the desktop window. Part of the background, so only its buttons stand out. */
const TitleBar = () => {
    // @ts-ignore
    const isDesktop = Boolean(window.go);
    const [isPinned, setIsPinned] = useState(false);
    const isMaximised = useIsMaximised(isDesktop);

    if (!isDesktop) return null;

    const togglePin = async () => {
        const next = !isPinned;
        setIsPinned(next);
        try {
            // @ts-ignore
            await window.go.main.App.SetAlwaysOnTop(next);
        } catch (error) {
            console.error('Could not change whether the window stays on top:', error);
            setIsPinned(!next);
        }
    };

    return (
        <div className="group relative z-50 h-[38px] shrink-0 w-full flex items-center gap-0.5 pr-[7px] select-none">
            <div className="wails-drag flex-1 h-full flex items-center gap-2 pl-[17px]">
                <Logo className="w-[21px] h-[21px] transition-transform duration-300 ease-spring playful:group-hover:-rotate-6 playful:group-hover:scale-110" />
                <span className="font-display text-sm font-semibold tracking-wider text-soft">YAVAM</span>
            </div>
            <WindowButton
                label={isPinned ? 'Unpin from Top' : 'Pin to Top'}
                onClick={togglePin}
                isPressed={isPinned}
                className={isPinned ? 'bg-gloss shadow-gloss text-accent-ink' : undefined}
            >
                <Pin size={15} className={clsx('transition-transform duration-300 ease-spring', isPinned && '-rotate-[24deg] fill-current')} />
            </WindowButton>
            <span className="w-px h-4 mx-1.5 bg-content/15" />
            <WindowButton label="Minimise" onClick={WindowMinimise}><Minus size={16} /></WindowButton>
            <WindowButton label={isMaximised ? 'Restore' : 'Maximise'} onClick={WindowToggleMaximise}>
                {isMaximised ? <Copy size={14} className="-scale-x-100" /> : <Square size={13} />}
            </WindowButton>
            <WindowButton label="Close" onClick={Quit} className="text-soft hover:bg-danger hover:text-status-ink"><X size={16} /></WindowButton>
        </div>
    );
};

export default TitleBar;
