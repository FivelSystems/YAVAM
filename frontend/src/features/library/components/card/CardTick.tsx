import clsx from 'clsx';
import { Check } from 'lucide-react';
import { VarPackage } from '../../../../types';

interface CardTickProps {
    pkg: VarPackage;
    isChecked: boolean;
    /** While packages are being picked every card shows its tick, otherwise only the one pointed at. */
    isSelecting: boolean;
    onToggleSelected: (pkg: VarPackage) => void;
    className?: string;
}

/** Adds a package to the selection, or takes it out, without the keyboard. */
export const CardTick = ({ pkg, isChecked, isSelecting, onToggleSelected, className }: CardTickProps) => (
    <button
        role="checkbox"
        aria-checked={isChecked}
        aria-label="Select package"
        title={isChecked ? 'Remove from the selection' : 'Select'}
        onClick={e => { e.stopPropagation(); onToggleSelected(pkg); }}
        className={clsx(
            'w-[26px] h-[26px] shrink-0 grid place-items-center rounded-full border-2 transition-opacity',
            isChecked ? 'bg-accent border-accent text-accent-ink playful:animate-squish' : 'bg-canvas/60 border-content/80',
            !isSelecting && 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100',
            className,
        )}
    >
        {isChecked && <Check size={15} strokeWidth={3} />}
    </button>
);
