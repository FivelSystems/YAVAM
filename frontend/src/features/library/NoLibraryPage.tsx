import { useState } from 'react';
import { FolderPlus, Library } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Scene } from '../../components/ui/Scene';
import { isHost } from '../../services/host';
import { useLibraryWindow } from '../library-manager/LibraryWindowContext';
import { RestoreBackupDialog } from '../settings/components/RestoreBackupDialog';

/** Takes the place of every page about a library while there is none. Only the computer itself can add one. */
export const NoLibraryPage = () => {
    const { open } = useLibraryWindow();
    const [isRestoring, setIsRestoring] = useState(false);
    if (!isHost()) return (
        <Scene Icon={Library} title="Nothing is shared here yet">
            <p className="max-w-md">Libraries appear here once the computer that runs YAVAM shares one with other devices.</p>
        </Scene>
    );
    return (
        <Scene Icon={Library} title="Where are your packages?">
            <p className="max-w-md">Show YAVAM the folder where you keep your .var files. For most people that is <b className="text-content">AddonPackages</b>, inside the VaM folder. YAVAM calls it a library.</p>
            <Button icon={<FolderPlus size={17} />} onClick={() => open('add')}>Add a library…</Button>
            <p className="max-w-md text-muted">YAVAM only reads it. Nothing is moved or changed until you ask.</p>
            <p>Coming from another computer? <button onClick={() => setIsRestoring(true)} className="font-semibold text-accent-text hover:underline">Restore a backup…</button></p>
            <RestoreBackupDialog isOpen={isRestoring} onClose={() => setIsRestoring(false)} />
        </Scene>
    );
};
