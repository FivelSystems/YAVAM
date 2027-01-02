import { AlertTriangle } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { useLibraryContext } from '../../context/LibraryContext';
import { useLibraryAccess } from '../../hooks/useLibraryAccess';
import { isHost } from '../../services/host';
import { isSamePath } from '../../utils/normalizePath';
import { useLibraryWindow } from '../library-manager/LibraryWindowContext';
import { whatIsWrong } from './pauseWords';

/** Why nothing can be added to a library, and the way out. Other devices only get the reason. */
export const PausedNote = ({ library, className = '' }: { library: string; className?: string }) => {
    const { librarySettings, nameOf } = useLibraryContext();
    const { open } = useLibraryWindow();
    const settings = librarySettings.find(({ path }) => isSamePath(path, library));
    if (!settings?.pause) return null;
    const { pause, canSwitch } = settings;
    const where = canSwitch ? `, only from ${pause === 'game' ? 'AddonPackages inside it' : 'the game’s AddonPackages folder'}` : '';
    const [title, note] = isHost()
        ? [`${nameOf(library)} ${whatIsWrong(pause)}`, `VaM does not load packages from here${where}. Adding packages is paused until you ${canSwitch ? 'switch' : 'choose another folder'}.`]
        : [`Adding packages to ${nameOf(library)} is paused`, 'VaM would not load them from there. It can be fixed on the computer that runs YAVAM.'];
    return (
        <div role="status" className={`shrink-0 flex flex-wrap items-center gap-3 rounded-xl bg-warning/15 px-3.5 py-3 ${className}`}>
            <AlertTriangle size={20} className="shrink-0 text-warning" />
            <p className="flex-1 min-w-[200px]">
                <b className="block font-display text-[15px] leading-5 font-medium text-content">{title}</b>
                <small className="block text-[13px] leading-[18px] text-soft">{note}</small>
            </p>
            {isHost() && <Button variant="secondary" size="sm" className="h-9 max-md:w-full" onClick={() => open(canSwitch ? 'switch' : 'move', library)}>{canSwitch ? 'Fix it…' : 'Change folder…'}</Button>}
        </div>
    );
};

/** Above the packages, for whoever could add some. */
export const PausedBanner = ({ libraries }: { libraries: string[] }) => {
    const { canEdit, isPaused } = useLibraryAccess();
    const paused = libraries.find(path => isPaused(path) && canEdit(path));
    return paused ? <PausedNote library={paused} className="mx-3 md:mx-6 mt-2" /> : null;
};
