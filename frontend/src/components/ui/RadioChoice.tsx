import clsx from 'clsx';

interface RadioChoiceProps {
    /** Shared by the choices that exclude each other. */
    name: string;
    isOn: boolean;
    title: string;
    note: string;
    onPick: () => void;
}

/** One of a few choices that need a word of explanation each. */
export const RadioChoice = ({ name, isOn, title, note, onPick }: RadioChoiceProps) => (
    <label className={clsx('flex items-start gap-3 rounded-xl px-3.5 py-3 cursor-pointer', isOn ? 'bg-accent/15' : 'bg-content/5 hover:bg-content/10')}>
        <input type="radio" name={name} checked={isOn} onChange={onPick} className="mt-0.5 w-[18px] h-[18px] shrink-0 accent-[var(--accent)]" />
        <span className="min-w-0"><b className="block font-semibold text-content">{title}</b><small className="block text-[13px] text-soft">{note}</small></span>
    </label>
);
