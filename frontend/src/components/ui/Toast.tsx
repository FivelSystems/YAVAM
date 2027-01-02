import { ReactNode, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Info, LucideIcon, X } from 'lucide-react';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import { useIsPhone } from '../../hooks/useIsPhone';
import { Button } from './Button';
import { PercentRing } from './PercentRing';

export type ToastType = 'success' | 'error' | 'info' | 'warning' | 'progress';

export interface ToastAction {
    label: string;
    run: () => void;
}

export interface ToastItem {
    id: string;
    message: string;
    type: ToastType;
    note?: ReactNode;
    actions?: ToastAction[];
    /**
     * Waits for an answer: it stays, has no close button, and swiping it away is the same as ignoring it.
     * `about` changes with what it asks.
     */
    question?: { about: string; ignore: () => void };
    /** Files done so far, for `progress`. */
    progress?: { current: number; total: number };
    /** Follows the running library scan. */
    isScan?: boolean;
}

interface ToastProps {
    toast: ToastItem;
    onRemove: (id: string) => void;
}

interface ToastBodyProps extends ToastProps {
    percent?: number;
    closeLabel?: string;
    /** Extra buttons beside the close button. */
    controls?: ReactNode;
    children?: ReactNode;
}

const SHORT_MS = 5000;
const LONG_MS = 9000;
const RETRY_MS = 1000;
const SWIPE_PX = 80;
const WAKE_MS = 1000;

const LOOKS: Record<Exclude<ToastType, 'progress'>, { Icon: LucideIcon; tone: string; mark: string }> = {
    success: { Icon: Check, tone: '[--tone:var(--go)]', mark: 'bg-go text-status-ink' },
    info: { Icon: Info, tone: '[--tone:var(--text)]', mark: 'bg-content text-inverse' },
    warning: { Icon: AlertTriangle, tone: '[--tone:var(--warning)]', mark: 'bg-warning text-status-ink' },
    error: { Icon: X, tone: '[--tone:var(--danger)]', mark: 'bg-danger text-status-ink' },
};

/** Errors and running work stay until they are dealt with. Anything to read or choose stays longer. */
const lifetimeOf = ({ type, note, actions, question }: ToastItem) => {
    if (question || type === 'error' || type === 'progress') return null;
    return note || actions?.length ? LONG_MS : SHORT_MS;
};

const percentOf = ({ progress }: ToastItem) => (progress?.total ? Math.round((progress.current / progress.total) * 100) : 0);
const fileCount = ({ progress }: ToastItem) => progress && `${progress.current.toLocaleString()} of ${progress.total.toLocaleString()} files`;

const Mark = ({ type, percent }: { type: ToastType; percent: number }) => {
    if (type === 'progress') return <PercentRing percent={percent} className="-ml-3.5">{percent}<small className="text-[9px] text-soft">%</small></PercentRing>;
    const { Icon, mark } = LOOKS[type];
    return <span className={clsx('-ml-3.5 w-[46px] h-[46px] shrink-0 grid place-items-center rounded-full border-[2.5px] border-edge shadow-sticker -rotate-[9deg]', mark)}><Icon size={20} strokeWidth={2.6} /></span>;
};

/** Others decide when a question appears, so its buttons must not catch a click that was meant for what lies under it. */
const useIsAwake = (about?: string) => {
    const [awakeFor, setAwakeFor] = useState<string>();
    useEffect(() => {
        if (about === undefined) return;
        const timer = setTimeout(() => setAwakeFor(about), WAKE_MS);
        return () => clearTimeout(timer);
    }, [about]);
    return about === awakeFor;
};

/** The surface of a toast: how it comes, goes and is swiped away. It stays mounted while its content changes. */
export const Toast = ({ toast, onRemove, children }: ToastProps & { children: ReactNode }) => {
    const isPhone = useIsPhone();
    const surface = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const lifetime = lifetimeOf(toast);
        if (lifetime === null) return;
        let timer: ReturnType<typeof setTimeout>;
        // Asking at the end, instead of following enter and leave events, cannot get stuck when a hovered toast is removed.
        const leaveUnlessInUse = () => {
            if (surface.current?.parentElement?.matches(':hover, :focus-within')) timer = setTimeout(leaveUnlessInUse, RETRY_MS);
            else onRemove(toast.id);
        };
        timer = setTimeout(leaveUnlessInUse, lifetime);
        return () => clearTimeout(timer);
    }, [toast, onRemove]);

    return (
        <motion.div
            ref={surface}
            layout="position"
            role={toast.type === 'error' ? 'alert' : undefined}
            initial={{ opacity: 0, y: 26, scale: 0.86 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.86, transition: { duration: 0.16 } }}
            transition={{ type: 'spring', stiffness: 460, damping: 26 }}
            drag={isPhone ? 'x' : false}
            dragSnapToOrigin
            onDragEnd={(_, { offset }) => {
                if (Math.abs(offset.x) <= SWIPE_PX) return;
                onRemove(toast.id);
                toast.question?.ignore();
            }}
            className={clsx(
                'pointer-events-auto touch-pan-y w-full md:w-auto md:min-w-[250px] md:max-w-[380px] py-[11px] pr-2.5 rounded-2xl shadow-floating bg-float',
                'bg-[radial-gradient(90px_90px_at_14px_28px,color-mix(in_srgb,var(--tone)_30%,transparent),transparent)]',
                toast.type === 'progress' ? 'md:!w-80 [--tone:var(--accent)]' : LOOKS[toast.type].tone,
            )}
        >
            {children}
        </motion.div>
    );
};

export const ToastBody = ({ toast, onRemove, percent = percentOf(toast), closeLabel = 'Close', controls, children }: ToastBodyProps) => {
    const note = toast.note ?? fileCount(toast);
    const isAwake = useIsAwake(toast.question?.about);
    return (
        <>
            <div className="flex items-center gap-3">
                <Mark type={toast.type} percent={percent} />
                <div className="flex-1 min-w-0 py-[3px]">
                    <p className="font-display text-[15.5px] leading-5 font-medium text-content break-words">{toast.message}</p>
                    {note && <div className="mt-px text-[13px] leading-[18px] font-semibold text-soft tabular-nums">{note}</div>}
                </div>
                <div className="self-start flex mt-0.5">
                    {controls}
                    {!toast.question && <button onClick={() => onRemove(toast.id)} aria-label={closeLabel} title={closeLabel} className="w-10 h-10 md:w-[30px] md:h-[30px] grid place-items-center rounded-full text-soft hover:text-content hover:bg-content/10"><X size={16} /></button>}
                </div>
            </div>
            {children}
            {!!toast.actions?.length && (
                <div className="flex flex-wrap gap-2 pt-2 pb-[3px] pl-11">
                    {toast.actions.map((action, index) => (
                        <Button key={action.label} size="sm" disabled={!isAwake} variant={toast.type === 'error' && index === 0 ? 'primary' : 'secondary'} className="max-md:h-[42px]" onClick={() => { onRemove(toast.id); action.run(); }}>{action.label}</Button>
                    ))}
                </div>
            )}
        </>
    );
};
