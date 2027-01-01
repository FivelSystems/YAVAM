import { useRef, useState } from 'react';
import { Dices, FileOutput, Trash2, Upload } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { useToasts } from '../../../context/ToastContext';
import { useAppearance } from '../AppearanceContext';
import { fromThemeFile, THEME_FILE_LIMIT_BYTES, toThemeFile } from '../themeFile';
import { surpriseSeeds, Theme, ThemeSeeds } from '../themes';

const ACCENTS = ['#ff5c8a', '#ff7a59', '#ffb84d', '#9ad46b', '#3dd6c0', '#5cb8ff', '#a98bff', '#f08bd8'];
const MAIN_COLOURS: [keyof ThemeSeeds, string][] = [['accent', 'Main colour'], ['bg', 'Background'], ['text', 'Text']];
const STATUS_COLOURS: [keyof ThemeSeeds, string][] = [['go', 'Enabled'], ['warning', 'Attention'], ['danger', 'Delete and errors'], ['duplicate', 'Duplicates']];

const downloadTheme = (theme: Theme) => {
    const url = URL.createObjectURL(new Blob([toThemeFile(theme)], { type: 'text/css' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${theme.name}.css`;
    link.click();
    URL.revokeObjectURL(url);
};

/** Changes the active theme's colours, or brings a theme in from a file. */
export const ThemeEditor = () => {
    const { theme, addTheme, editSeeds, renameTheme, deleteTheme } = useAppearance();
    const { addToast } = useToasts();
    const [showsStatusColours, setShowsStatusColours] = useState(false);
    const fileInput = useRef<HTMLInputElement>(null);

    const openThemeFile = async (file: File | undefined) => {
        if (!file) return;
        const added = file.size <= THEME_FILE_LIMIT_BYTES ? fromThemeFile(await file.text(), file.name) : null;
        if (!added) return addToast('That file is not a YAVAM theme.', 'warning');
        addTheme(added);
        addToast(`${added.name} added.`, 'success');
    };

    const colours = showsStatusColours ? [...MAIN_COLOURS, ...STATUS_COLOURS] : MAIN_COLOURS;
    return (
        <div className="grid gap-4">
            <div role="group" aria-label="Main colour" className="flex flex-wrap items-center gap-2.5">
                {ACCENTS.map(accent => (
                    <button
                        key={accent}
                        onClick={() => editSeeds({ accent })}
                        aria-label={`Main colour ${accent}`}
                        aria-pressed={theme.seeds.accent === accent}
                        style={{ backgroundColor: accent }}
                        className="w-8 h-8 rounded-full shadow-gloss transition-transform duration-200 ease-spring hover:scale-110 aria-pressed:ring-[3px] aria-pressed:ring-content"
                    />
                ))}
                <Button variant="secondary" size="sm" icon={<Dices size={16} />} onClick={() => editSeeds(surpriseSeeds())}>Surprise me</Button>
            </div>

            <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2">
                {colours.map(([key, label]) => (
                    <label key={key} className="flex items-center gap-3 p-2 rounded-lg cursor-pointer hover:bg-content/5">
                        <input type="color" value={theme.seeds[key]} onChange={event => editSeeds({ [key]: event.target.value })} className="w-10 h-10 shrink-0 p-0 bg-transparent cursor-pointer" />
                        <span className="min-w-0 text-sm font-semibold text-content">{label}<span className="block font-mono text-xs font-normal text-muted">{theme.seeds[key]}</span></span>
                    </label>
                ))}
            </div>
            {!showsStatusColours && (
                <button onClick={() => setShowsStatusColours(true)} className="justify-self-start text-left text-sm text-accent-text hover:underline">
                    Change the colours for enabled, attention, delete and duplicates
                </button>
            )}

            <p className="text-sm text-muted">
                {!theme.isCustom && `Changing a colour makes your own copy of ${theme.name}. The original stays. `}
                Text is lightened or darkened when needed, so it stays readable.
            </p>

            {theme.isCustom && <Input label="Theme name" value={theme.name} onChange={event => renameTheme(event.target.value)} maxLength={40} />}
            <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" icon={<Upload size={15} />} onClick={() => fileInput.current?.click()}>Open theme file…</Button>
                <Button variant="secondary" size="sm" icon={<FileOutput size={15} />} onClick={() => downloadTheme(theme)}>Export theme</Button>
                {theme.isCustom && <Button variant="danger" size="sm" icon={<Trash2 size={15} />} onClick={deleteTheme}>Delete theme</Button>}
            </div>
            <input
                ref={fileInput}
                type="file"
                accept=".css"
                hidden
                onChange={event => { void openThemeFile(event.target.files?.[0]); event.target.value = ''; }}
            />
        </div>
    );
};
