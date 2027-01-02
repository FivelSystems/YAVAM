import { FileWarning, Search } from 'lucide-react';
import { isOwnUseUnknown, OwnFilesState } from '../../services/ownFiles';
import { isHost } from '../../services/host';
import { UnreadFilesLink } from './OwnFileFolders';
import { describeGap } from './ownFileWords';

/** Said wherever YAVAM would otherwise call a package unused. */
export const OwnFilesGap = ({ state, what }: { state: OwnFilesState; what: string }) => {
    if (!isOwnUseUnknown(state)) return null;
    const Icon = state === 'reading' ? Search : FileWarning;
    return (
        <p role="status" className="flex items-start gap-2.5 px-3.5 py-2 rounded-xl bg-warning/15 text-[13px] leading-5 text-soft">
            <Icon size={16} className="mt-0.5 shrink-0 text-warning" />
            <span>{describeGap(state, what)}{state === 'partial' && isHost() && <> <UnreadFilesLink>See which files…</UnreadFilesLink></>}</span>
        </p>
    );
};
