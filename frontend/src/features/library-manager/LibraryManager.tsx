import { useState } from 'react';
import clsx from 'clsx';
import { Reorder } from 'framer-motion';
import { ChevronLeft, FolderPlus, Lock, SlidersHorizontal, Library } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { useLibraryContext } from '../../context/LibraryContext';
import { useIsPhone } from '../../hooks/useIsPhone';
import { useLibraryAccess } from '../../hooks/useLibraryAccess';
import { useLibrarySummaries } from '../../hooks/useLibrarySummaries';
import { isHost } from '../../services/host';
import { LibrarySummary } from '../../services/libraries';
import { OwnFileFolders } from '../own-files/OwnFileFolders';
import { LibraryDetails } from './components/LibraryDetails';
import { AllLibrariesRow, LibraryRow, OpenNow, ROW } from './components/LibraryRow';
import { LibraryStatus } from './components/LibraryStatus';
import { useLibraryWindow } from './LibraryWindowContext';

interface ManagerProps {
    isOpen: boolean;
    /** The library to show first. */
    initialPath: string;
}

interface SimpleListProps {
    summaries: Record<string, LibrarySummary>;
    onOpen: (path: string) => void;
    onSetUp?: (path: string) => void;
}

/** The libraries as large buttons, for phones and for devices that may only switch between them. */
const SimpleList = ({ summaries, onOpen, onSetUp }: SimpleListProps) => {
    const { librarySettings, activeLibraryPath, isMixed, nameOf } = useLibraryContext();
    const { isLocked, needsOwnPassword } = useLibraryAccess();
    const { open } = useLibraryWindow();
    return (
        <ul className="grid grid-cols-1 gap-1.5">
            {librarySettings.map(({ path }) => {
                const isClosed = isLocked(path);
                const isOpenNow = path === activeLibraryPath && !isMixed && !isClosed;
                return (
                    <li key={path} className={clsx(ROW, 'pl-4 pr-3', isOpenNow ? 'bg-accent/15' : 'bg-content/5')}>
                        <button onClick={() => (isClosed ? open('unlock', path) : onOpen(path))} className="flex-1 min-w-0 self-stretch text-left">
                            <b className="flex items-center gap-1.5 font-display text-[15px] font-medium text-content"><span className="truncate">{nameOf(path)}</span>{isClosed && <Lock size={14} className="shrink-0" aria-label="Locked" />}</b>
                            <small className="block text-[13px] text-soft tabular-nums">
                                {isClosed ? (needsOwnPassword(path) ? 'Needs its password' : 'Sign in again to open it') : <LibraryStatus path={path} summary={summaries[path]} />}
                            </small>
                        </button>
                        {isOpenNow && <span className="text-accent-text"><OpenNow /></span>}
                        {onSetUp && <button aria-label={`Settings of ${nameOf(path)}`} title="Settings" onClick={() => onSetUp(path)} className="w-11 h-11 grid place-items-center rounded-full text-soft hover:text-content hover:bg-content/10"><SlidersHorizontal size={18} /></button>}
                    </li>
                );
            })}
        </ul>
    );
};

/**
 * Every library in one place: switch, reorder and set up. Other devices only switch. A narrow window
 * shows the list first and the settings of one library after it.
 */
export const LibraryManager = ({ isOpen, initialPath }: ManagerProps) => {
    const { libraries, librarySettings, nameOf, openLibrary, reorderLibraries } = useLibraryContext();
    const { open, closeAll } = useLibraryWindow();
    const isPhone = useIsPhone();
    const isManageable = isHost();
    const summaries = useLibrarySummaries(libraries);
    const [selectedPath, setSelectedPath] = useState(initialPath);
    const [isSettingUp, setIsSettingUp] = useState(false);
    const selected = librarySettings.find(({ path }) => path === selectedPath) ?? librarySettings[0];

    const openAndClose = (path: string) => {
        openLibrary(path);
        closeAll();
    };
    const move = (path: string, step: number) => {
        const order = libraries.filter(other => other !== path);
        const target = libraries.indexOf(path) + step;
        if (target < 0 || target > order.length) return;
        order.splice(target, 0, path);
        void reorderLibraries(order);
    };
    const addButton = <Button variant="secondary" icon={<FolderPlus size={17} />} className="justify-self-start self-start" onClick={() => open('add', selected?.path)}>Add library…</Button>;

    if (isManageable && isPhone && isSettingUp && selected) {
        return (
            <Modal isOpen={isOpen} onClose={closeAll} title={nameOf(selected.path)} Icon={Library} footer={<Button variant="secondary" icon={<ChevronLeft size={17} />} className="mr-auto" onClick={() => setIsSettingUp(false)}>All libraries</Button>}>
                <LibraryDetails key={selected.path} library={selected} summary={summaries[selected.path]} />
            </Modal>
        );
    }
    if (isPhone || !isManageable) {
        const setUp = (path: string) => {
            setSelectedPath(path);
            setIsSettingUp(true);
        };
        return (
            <Modal isOpen={isOpen} onClose={closeAll} title="Libraries" Icon={Library}>
                <div className="grid grid-cols-1 gap-3">
                    <AllLibrariesRow summaries={summaries} onOpened={closeAll} />
                    <SimpleList summaries={summaries} onOpen={openAndClose} onSetUp={isManageable ? setUp : undefined} />
                    {isManageable && addButton}
                    {isManageable && <OwnFileFolders />}
                </div>
            </Modal>
        );
    }
    return (
        <Modal isOpen={isOpen} onClose={closeAll} title="Libraries" Icon={Library} size="xl" isFlush className="h-[min(740px,calc(100vh-48px))]">
            <div className="h-full flex gap-2 px-4 pb-4">
                <div className="w-[280px] lg:w-[340px] shrink-0 flex flex-col gap-3 overflow-y-auto custom-scrollbar rounded-3xl bg-content/5 p-3.5">
                    <AllLibrariesRow summaries={summaries} onOpened={closeAll} />
                    {libraries.length > 1 && <p className="ml-2 text-[13px] text-soft">Tick the ones you want to see together.</p>}
                    <Reorder.Group axis="y" values={libraries} onReorder={order => { void reorderLibraries(order); }} className="grid grid-cols-1 gap-1.5" layoutScroll>
                        {librarySettings.map(library => (
                            <LibraryRow
                                key={library.path}
                                library={library}
                                summary={summaries[library.path]}
                                isSelected={library === selected}
                                onSelect={() => setSelectedPath(library.path)}
                                onMove={step => move(library.path, step)}
                                onOpen={() => openAndClose(library.path)}
                            />
                        ))}
                    </Reorder.Group>
                    {addButton}
                    <OwnFileFolders />
                </div>
                <div className="flex-1 min-w-0 overflow-y-auto custom-scrollbar px-4 pb-4">
                    {selected && <LibraryDetails key={selected.path} library={selected} summary={summaries[selected.path]} />}
                </div>
            </div>
        </Modal>
    );
};
