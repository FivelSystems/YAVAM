import { Lock } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Scene } from '../../components/ui/Scene';
import { useLibraryContext } from '../../context/LibraryContext';
import { useLibraryWindow } from './LibraryWindowContext';

/** Takes the place of every page about a library on a device that has not opened it. */
export const LockedLibraryPage = () => {
    const { activeLibraryPath, libraries, nameOf } = useLibraryContext();
    const { open } = useLibraryWindow();
    return (
        <Scene Icon={Lock} title={`${nameOf(activeLibraryPath)} is locked`}>
            <p className="max-w-md">It was locked at the computer, so this device has to ask before it can look inside.</p>
            <div className="flex flex-wrap justify-center gap-3">
                <Button icon={<Lock size={16} />} onClick={() => open('unlock')}>Open it…</Button>
                {libraries.length > 1 && <Button variant="secondary" onClick={() => open('libraries')}>Other libraries</Button>}
            </div>
        </Scene>
    );
};
