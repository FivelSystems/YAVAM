import { ReactNode } from 'react';
import clsx from 'clsx';
import { AlertTriangle } from 'lucide-react';
import { Toggle } from '../../../components/ui/Toggle';

/** Marks the place a search led to, see useFoundSetting. */
const FOUND_STYLE = 'rounded-xl transition duration-500 data-[found]:bg-accent/20 data-[found]:ring-8 data-[found]:ring-accent/20';

interface SettingSectionProps {
    title: string;
    note?: ReactNode;
    children: ReactNode;
}

export const SettingSection = ({ title, note, children }: SettingSectionProps) => (
    <section aria-label={title} className="max-w-[720px] grid grid-cols-1 gap-3.5 pb-8">
        <div data-setting={title} className={FOUND_STYLE}>
            <h2 className="text-[19px] leading-6 font-semibold text-content">{title}</h2>
            {note && <p className="mt-1 text-sm text-soft">{note}</p>}
        </div>
        {children}
    </section>
);

interface SettingRowProps {
    title: ReactNode;
    note?: ReactNode;
    /** Gives the control the whole width on phones. */
    isWideOnPhones?: boolean;
    children?: ReactNode;
}

export const SettingRow = ({ title, note, isWideOnPhones = false, children }: SettingRowProps) => (
    <div data-setting={typeof title === 'string' ? title : undefined} className={clsx('flex flex-wrap md:flex-nowrap items-center gap-x-5 gap-y-2 min-h-11', FOUND_STYLE)}>
        <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-content">{title}</p>
            {note && <p className="text-[13px] leading-[18px] text-soft">{note}</p>}
        </div>
        <div className={clsx('shrink-0 flex items-center gap-2', isWideOnPhones && 'max-md:basis-full max-md:[&>*]:flex-1')}>{children}</div>
    </div>
);

interface SettingToggleProps {
    title: string;
    note?: ReactNode;
    checked: boolean;
    onChange: (checked: boolean) => void;
    disabled?: boolean;
    isRisky?: boolean;
}

/** The whole row switches it, so it is easy to hit on a phone. */
export const SettingToggle = ({ title, note, checked, onChange, disabled, isRisky }: SettingToggleProps) => (
    <label className={clsx('block', !disabled && 'cursor-pointer')}>
        <SettingRow title={title} note={note}>
            <Toggle checked={checked} onChange={onChange} ariaLabel={title} disabled={disabled} variant={isRisky ? 'danger' : 'primary'} />
        </SettingRow>
    </label>
);

/** A raised block for things that are not a single setting: an address, a device, a code. */
export const SettingPanel = ({ children, className }: { children: ReactNode; className?: string }) => (
    <div className={clsx('flex flex-wrap items-center gap-3.5 rounded-2xl bg-surface px-5 py-3.5', className)}>{children}</div>
);

export const SettingWarning = ({ children }: { children: ReactNode }) => (
    <div className="flex items-start gap-3 rounded-2xl bg-warning/15 px-5 py-3.5 text-sm text-content">
        <AlertTriangle size={17} className="mt-0.5 shrink-0 text-warning" />
        <div>{children}</div>
    </div>
);

export const SettingError = ({ children }: { children: ReactNode }) => <p role="alert" className="text-sm font-semibold text-danger">{children}</p>;
