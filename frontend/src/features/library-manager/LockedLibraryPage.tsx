import { Lock } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { useLibraryContext } from '../../context/LibraryContext';
import { useLibraryWindow } from './LibraryWindowContext';

/** Takes the place of every page about a library on a device that has not opened it. */
export const LockedLibraryPage = () => {
    const { activeLibraryPath, libraries, nameOf } = useLibraryContext();
    const { open } = useLibraryWindow();
    return (
        <div className="h-full flex flex-col items-center justify-center gap-4 p-6 text-center">
            <span className="w-24 h-24 grid place-items-center rounded-3xl bg-content/5 text-soft"><Lock size={44} /></span>
            <h2 className="text-2xl font-semibold text-content">{nameOf(activeLibraryPath)} is locked</h2>
            <p className="max-w-md text-sm text-soft">It was locked at the computer, so this device has to ask before it can look inside.</p>
            <div className="flex flex-wrap justify-center gap-3">
                <Button icon={<Lock size={16} />} onClick={() => open('unlock')}>Open it…</Button>
                {libraries.length > 1 && <Button variant="secondary" onClick={() => open('libraries')}>Other libraries</Button>}
            </div>
        </div>
    );
};
