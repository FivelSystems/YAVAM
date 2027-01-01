import { CSSProperties } from 'react';
import { Check } from 'lucide-react';
import clsx from 'clsx';
import { useAppearance } from '../AppearanceContext';
import { Theme } from '../themes';
import { themeVariables } from '../themeVariables';

interface ThemeTileProps {
    theme: Theme;
    isActive: boolean;
    onPick: () => void;
}

const SWATCH_CLASS = 'w-4 h-4 rounded-full';

/** The sample sets the theme's own variables, so the usual colour names show that theme inside it. */
const ThemeTile = ({ theme, isActive, onPick }: ThemeTileProps) => (
    <button type="button" onClick={onPick} aria-pressed={isActive} className="min-w-0 grid gap-1.5 text-sm font-semibold text-soft aria-pressed:text-content rounded-lg">
        <span
            aria-hidden="true"
            style={themeVariables(theme) as CSSProperties}
            className={clsx(
                'relative h-20 flex items-end gap-1.5 p-3 rounded-lg bg-canvas bg-glow transition-transform duration-200 ease-spring hover:-translate-y-0.5',
                isActive ? 'ring-[3px] ring-accent' : 'ring-1 ring-line',
            )}
        >
            <span className="mr-auto font-display text-xl leading-none text-content">Aa</span>
            <span className={clsx(SWATCH_CLASS, 'bg-float')} />
            <span className={clsx(SWATCH_CLASS, 'bg-go')} />
            <span className={clsx(SWATCH_CLASS, 'bg-accent')} />
            {isActive && <span className="absolute top-2 right-2 w-5 h-5 grid place-items-center rounded-full bg-accent text-accent-ink animate-squish"><Check size={13} strokeWidth={3} /></span>}
        </span>
        <span className="truncate">{theme.name}</span>
    </button>
);

const SHORT_LIST_LENGTH = 6;

/** The short list holds only the first themes. */
export const ThemePicker = ({ isShort = false }: { isShort?: boolean }) => {
    const { theme: active, themes, update } = useAppearance();
    return (
        <div role="group" aria-label="Theme" className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-3 p-1">
            {(isShort ? themes.slice(0, SHORT_LIST_LENGTH) : themes).map(theme => (
                <ThemeTile key={theme.id} theme={theme} isActive={theme.id === active.id} onPick={() => update({ themeId: theme.id })} />
            ))}
        </div>
    );
};
