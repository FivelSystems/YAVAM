import { FileSearch } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { useLibraryContext } from '../../context/LibraryContext';
import { usePackageContext } from '../../context/PackageContext';
import { isHost } from '../../services/host';
import { UsageGap } from '../../services/usage';
import { listed } from '../../utils/listed';
import { useLibraryWindow } from '../library-manager/LibraryWindowContext';
import { GapPage } from './GapPage';

const TITLES: Record<Exclude<UsageGap, ''>, string> = {
    libraries: 'Not all libraries are read yet',
    reading: 'Still reading your own files',
    partial: 'Not all of your own files could be read',
    unknown: 'YAVAM can’t say which packages are unused',
};

/** In place of the packages when a search asks for unused ones and nobody can know. */
export const UnusedGapPage = ({ onClear }: { onClear: () => void }) => {
    const { usageGap, unreadIn } = usePackageContext();
    const { nameOf } = useLibraryContext();
    const { open } = useLibraryWindow();
    if (!usageGap) return null;
    const where = unreadIn.length > 0 ? listed(unreadIn.map(nameOf)) : 'another library';
    const reason = {
        libraries: `Something in ${where} may need a package that looks unused.`,
        reading: 'One of them may need a package that looks unused.',
        partial: 'One of those may need a package that looks unused.',
        unknown: 'There is no answer about it on this device right now.',
    }[usageGap];
    return (
        <GapPage Icon={FileSearch} title={TITLES[usageGap]} reason={reason} onClear={onClear}>
            {usageGap === 'partial' && isHost() && <Button onClick={() => open('unread-files')}>See which files…</Button>}
            {usageGap === 'libraries' && isHost() && <Button onClick={() => open('libraries', unreadIn[0])}>Open libraries…</Button>}
        </GapPage>
    );
};
