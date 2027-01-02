import { Fragment, ReactNode } from 'react';
import clsx from 'clsx';
import { LucideIcon } from 'lucide-react';
import { AnchoredMenu, MenuDivider, MenuItem } from './AnchoredMenu';
import { BottomSheet } from './BottomSheet';

export interface ActionMenuItem {
    key: string;
    Icon: LucideIcon;
    label: string;
    shortcut?: string;
    tone?: 'go' | 'duplicate' | 'warning' | 'danger';
    run: () => void;
}

const TONES: Record<NonNullable<ActionMenuItem['tone']>, string> = { go: 'text-go', duplicate: 'text-duplicate', warning: 'text-warning', danger: '' };
const iconTone = ({ tone }: ActionMenuItem) => (tone ? TONES[tone] : 'text-soft');

interface ActionMenuProps {
    isOpen: boolean;
    title: string;
    groups: ActionMenuItem[][];
    /** Where it was clicked. Null opens a sheet at the bottom instead, for touch screens. */
    anchor: { x: number; y: number } | null;
    /** Shown above the items. */
    header?: ReactNode;
    onClose: () => void;
}

/** What can be done with something: a menu where it was clicked, a sheet on phones. */
export const ActionMenu = ({ isOpen, title, groups, anchor, header, onClose }: ActionMenuProps) => {
    if (isOpen && anchor) {
        return (
            <AnchoredMenu anchor={anchor} onClose={onClose} ariaLabel={`Actions for ${title}`} className="w-[300px]">
                <div className="px-3 pt-1.5 font-display text-base font-medium text-content text-center truncate">{title}</div>
                {header && <div className="flex justify-center px-3 py-1">{header}</div>}
                {groups.map(group => (
                    <Fragment key={group[0].key}>
                        <MenuDivider />
                        {group.map(item => (
                            <MenuItem key={item.key} tone={item.tone === 'danger' ? 'danger' : 'default'} icon={<item.Icon size={16} className={iconTone(item)} />} onSelect={item.run}>
                                <span className="flex-1 min-w-0">{item.label}</span>
                                {item.shortcut && <kbd className="shrink-0 font-sans text-xs font-medium text-muted">{item.shortcut}</kbd>}
                            </MenuItem>
                        ))}
                    </Fragment>
                ))}
            </AnchoredMenu>
        );
    }

    return (
        <BottomSheet isOpen={isOpen} title={title} onClose={onClose}>
            {header && <div className="px-4 pb-2 flex justify-center shrink-0">{header}</div>}
            <div className="px-3 pb-3 overflow-y-auto custom-scrollbar">
                {groups.flat().map(item => (
                    <button
                        key={item.key}
                        onClick={() => { onClose(); item.run(); }}
                        className={clsx('w-full flex items-center gap-3 px-4 min-h-[48px] rounded-lg text-left', item.tone === 'danger' ? 'text-danger hover:bg-danger/10' : 'text-content hover:bg-content/10')}
                    >
                        <item.Icon size={18} className={clsx('shrink-0', iconTone(item))} />
                        <span className="text-[15px] font-semibold">{item.label}</span>
                    </button>
                ))}
            </div>
        </BottomSheet>
    );
};
