import { LucideIcon, Search, X } from 'lucide-react';
import { Input } from '../../../components/ui/Input';
import { SettingEntry } from '../settingsIndex';

interface SettingsSearchProps {
    value: string;
    onChange: (value: string) => void;
    onSubmit: () => void;
}

export const SettingsSearch = ({ value, onChange, onSubmit }: SettingsSearchProps) => (
    <form role="search" className="relative flex-1 min-w-0 max-w-[420px]" onSubmit={event => { event.preventDefault(); onSubmit(); }}>
        <Search size={17} aria-hidden className="absolute z-10 left-4 top-1/2 -translate-y-1/2 text-soft pointer-events-none" />
        <Input
            value={value} placeholder="Find a setting" aria-label="Find a setting" className="!px-11"
            onChange={event => onChange(event.target.value)}
            onKeyDown={event => {
                if (event.key !== 'Escape' || !value) return;
                event.stopPropagation();
                onChange('');
            }}
        />
        {value && (
            <button type="button" aria-label="Clear the search" onClick={() => onChange('')} className="absolute right-1 top-1 w-8 h-8 grid place-items-center rounded-full text-soft hover:text-content hover:bg-content/10"><X size={16} /></button>
        )}
    </form>
);

interface SettingsResultsProps {
    query: string;
    found: SettingEntry[];
    sections: { id: string; label: string; Icon: LucideIcon }[];
    onPick: (entry: SettingEntry) => void;
}

export const SettingsResults = ({ query, found, sections, onPick }: SettingsResultsProps) => {
    if (found.length === 0) return <p role="status" className="text-sm text-soft"><b className="block text-[19px] leading-7 font-semibold text-content">No setting found</b>“{query.trim()}”</p>;
    return (
        <ul aria-label="Settings found" className="max-w-[720px] grid gap-2 pb-8">
            {found.map(entry => {
                const { label, Icon } = sections.find(({ id }) => id === entry.section)!;
                return (
                    <li key={`${entry.section} ${entry.title}`}>
                        <button onClick={() => onPick(entry)} className="w-full flex items-center gap-3.5 rounded-2xl bg-surface hover:bg-raised px-5 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-content">
                            <Icon size={19} className="shrink-0 text-soft" />
                            <span className="min-w-0">
                                <b className="block text-sm font-semibold text-content">{entry.title}</b>
                                <span className="block text-[13px] text-soft">{label}</span>
                            </span>
                        </button>
                    </li>
                );
            })}
        </ul>
    );
};
