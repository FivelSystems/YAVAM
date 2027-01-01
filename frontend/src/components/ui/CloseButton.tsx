import { X } from 'lucide-react';
import clsx from 'clsx';

interface CloseButtonProps {
    onClick: () => void;
    className?: string;
}

/** The close button in the corner of a dialog. */
export const CloseButton = ({ onClick, className }: CloseButtonProps) => (
    <button
        onClick={onClick}
        aria-label="Close"
        className={clsx('w-9 h-9 shrink-0 grid place-items-center rounded-full text-soft hover:text-content hover:bg-content/10 transition duration-200 ease-spring hover:scale-110', className)}
    >
        <X size={20} />
    </button>
);
