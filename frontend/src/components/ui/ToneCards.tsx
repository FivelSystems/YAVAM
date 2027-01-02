import { useId } from 'react';
import clsx from 'clsx';
import { Check, LucideIcon } from 'lucide-react';
import { TONE_FILL, toneStyle } from './toneStyle';

export interface ToneCard<T extends string> {
    id: T;
    label: string;
    Icon: LucideIcon;
    /** Theme colour of everything the choice touches. */
    tone: string;
    text: string;
    isDisabled?: boolean;
    /** How many are picked. Shown as a badge unless it is zero. */
    picked?: number;
    PickedIcon?: LucideIcon;
    ariaLabel?: string;
}

interface ToneCardsProps<T extends string> {
    title: string;
    cards: ToneCard<T>[];
    chosen: T | null;
    onChoose: (id: T) => void;
    hidesTitleOnPhone?: boolean;
}

/** The main question of a window or screen: coloured cards in a column, on phones a row that stays at the top. */
export const ToneCards = <T extends string>({ title, cards, chosen, onChoose, hidesTitleOnPhone = false }: ToneCardsProps<T>) => {
    const titleId = useId();
    return (
        <div className="grid gap-1.5 max-md:sticky max-md:top-0 max-md:z-10 max-md:px-2.5 max-md:pb-2 max-md:bg-[var(--panel,var(--surface))] max-md:border-b max-md:border-line/60">
            <h3 id={titleId} className={clsx('px-1 pb-1 text-sm text-soft', hidesTitleOnPhone && 'max-md:hidden')}>{title}</h3>
            <div role="radiogroup" aria-labelledby={titleId} className="grid gap-1.5 max-md:grid-flow-col max-md:auto-cols-fr max-md:gap-1">
                {cards.map(({ id, label, Icon, tone, text, isDisabled, picked = 0, PickedIcon = Check, ariaLabel }) => {
                    const isChosen = chosen === id;
                    return (
                        <button
                            key={id}
                            role="radio"
                            aria-checked={isChosen}
                            aria-label={ariaLabel}
                            disabled={isDisabled}
                            style={toneStyle(tone)}
                            onClick={() => onChoose(id)}
                            className={clsx(
                                'group relative min-w-0 flex items-center gap-3 px-2.5 py-[7px] rounded-xl text-left transition-transform duration-200 ease-spring enabled:active:scale-[.96] disabled:opacity-45',
                                'max-md:flex-col max-md:gap-1 max-md:px-0.5 max-md:py-2 max-md:text-center md:[@media(max-height:819px)]:py-1',
                                isChosen
                                    ? clsx(TONE_FILL, 'shadow-[inset_0_1.5px_0_rgb(255_255_255_/_.5),0_4px_0_color-mix(in_srgb,var(--tone)_62%,black)]')
                                    : 'text-content enabled:hover:bg-[color-mix(in_srgb,var(--tone)_12%,var(--raised))]',
                            )}
                        >
                            <span className={clsx('w-9 h-9 shrink-0 grid place-items-center rounded-full', isChosen ? 'bg-white/20' : 'text-[var(--tone)] bg-[color-mix(in_srgb,var(--tone)_18%,transparent)]')}><Icon size={20} /></span>
                            <span className="min-w-0 max-w-full md:flex-1">
                                <b className="block font-display text-sm leading-[19px] font-medium max-md:text-xs max-md:truncate">{label}</b>
                                <small className={clsx('block text-xs leading-4 max-md:hidden md:[@media(max-height:819px)]:hidden', !isChosen && 'text-soft')}>{text}</small>
                            </span>
                            {picked > 0 && (
                                <span aria-hidden="true" className={clsx('shrink-0 inline-flex items-center gap-1 h-6 pl-1.5 pr-2 rounded-md font-display text-[13px] font-semibold max-md:absolute max-md:top-0.5 max-md:right-0.5 max-md:h-5 max-md:px-1.5 max-md:text-xs', isChosen ? 'bg-surface text-content' : 'bg-[var(--tone)] text-[var(--tone-ink)]')}>
                                    <PickedIcon size={12} strokeWidth={3} className="max-md:hidden" />{picked.toLocaleString()}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>
        </div>
    );
};
