import clsx from 'clsx';
import { CATEGORIES, CategoryShortcuts } from '../library/categories';

const chip = (isOn: boolean) => clsx('h-9 px-3.5 shrink-0 inline-flex items-center gap-1.5 rounded-xl font-display text-sm transition-colors', isOn ? 'bg-content text-inverse font-semibold' : 'bg-content/5 text-soft');

/** The categories on phones, where the menu has no room for them. */
export const CategoryRow = ({ isActive, isShowingAll, pick, showAll }: CategoryShortcuts) => (
    <div role="group" aria-label="Categories" className="flex gap-1.5">
        <button aria-pressed={isShowingAll} onClick={showAll} className={chip(isShowingAll)}>All</button>
        {CATEGORIES.map(({ type, label, Icon }) => (
            <button key={type} aria-pressed={isActive(type)} onClick={e => pick(type, e)} className={chip(isActive(type))}><Icon size={15} />{label}</button>
        ))}
    </div>
);
