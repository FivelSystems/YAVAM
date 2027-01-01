import { useCallback, useMemo } from 'react';
import { ExternalLink, FolderInput, Info, LocateFixed, PocketKnife, User } from 'lucide-react';
import { ActionMenuItem } from '../../components/ui/ActionMenu';
import { useFilterContext } from '../../context/FilterContext';
import { useJobs } from '../../context/JobsContext';
import { useLibraryContext } from '../../context/LibraryContext';
import { useScreenContext } from '../../context/ScreenContext';
import { useToasts } from '../../context/ToastContext';
import { useLibraryAccess } from '../../hooks/useLibraryAccess';
import { OnlineListing, openWebPage } from '../../services/discover';
import { isSamePath } from '../../utils/normalizePath';
import { usePocket } from '../pocket/PocketContext';
import { offerKey } from '../pocket/pocketContent';
import { isInstallable } from './describeListing';
import { useDiscover } from './DiscoverContext';

/** Leads to a package in one of the libraries. */
export const useShowInLibrary = () => {
    const { activeLibraryPath, shownLibraries, openLibrary, nameOf } = useLibraryContext();
    const { locatePackage } = useFilterContext();
    const { setScreen } = useScreenContext();
    const { addToast } = useToasts();
    return useCallback((filePath: string, library: string) => {
        setScreen('library');
        if (isSamePath(library, activeLibraryPath) || shownLibraries.some(path => isSamePath(path, library))) {
            locatePackage(filePath, activeLibraryPath);
            return;
        }
        locatePackage(filePath, library);
        openLibrary(library);
        addToast(`Switched to ${nameOf(library)}`, 'info');
    }, [activeLibraryPath, shownLibraries, openLibrary, nameOf, locatePackage, setScreen, addToast]);
};

/** Names of the files that are on their way, in lower case. */
export const useDownloading = (): ReadonlySet<string> => {
    const { activeJobs } = useJobs();
    return useMemo(() => new Set(activeJobs.flatMap(({ downloads }) => downloads ?? []).map(name => name.toLowerCase())), [activeJobs]);
};

/** What can be done with an online package. */
export const useListingActions = () => {
    const { libraries } = useLibraryContext();
    const { canEdit } = useLibraryAccess();
    const { pocket, isInPocket, addKeysToPocket, dropFromPocket, actOn } = usePocket();
    const { change, open } = useDiscover();
    const showInLibrary = useShowInLibrary();
    const canInstall = libraries.some(canEdit);

    return useMemo(() => {
        const isPocketed = ({ id }: OnlineListing) => isInPocket({ filePath: offerKey(id) });
        const install = (listings: OnlineListing[]) => actOn('install', listings.map(({ id }) => offerKey(id)));
        const togglePocket = (listing: OnlineListing) => (isPocketed(listing) ? dropFromPocket : addKeysToPocket)([offerKey(listing.id)]);
        const showLocal = ({ installedPath, installedIn }: OnlineListing) => showInLibrary(installedPath, installedIn[0]);
        const canPocket = (listing: OnlineListing) => isPocketed(listing) || (canInstall && isInstallable(listing));

        const menuFor = (listing: OnlineListing): ActionMenuItem[][] => [
            [
                ...(canPocket(listing) ? [{ key: 'pocket', Icon: PocketKnife, label: isPocketed(listing) ? 'Take out of the pocket' : 'Add to pocket', run: () => togglePocket(listing) }] : []),
                ...(canInstall && isInstallable(listing) ? [{ key: 'install', Icon: FolderInput, label: 'Install…', run: () => install([listing]) }] : []),
                ...(listing.installedIn.length > 0 ? [{ key: 'show', Icon: LocateFixed, label: 'Show in the library', run: () => showLocal(listing) }] : []),
            ],
            [
                { key: 'details', Icon: Info, label: 'Details', run: () => open(listing.id) },
                { key: 'creator', Icon: User, label: 'More from this creator', run: () => change({ creator: listing.creator, list: '' }) },
                { key: 'page', Icon: ExternalLink, label: 'Open its page on the VaM Hub', run: () => openWebPage(listing.pageUrl) },
            ],
        ].filter(group => group.length > 0);

        return { canInstall, isPocketed, canPocket, install, togglePocket, showLocal, menuFor };
        // The pocket decides what isInPocket answers.
    }, [pocket, canInstall, isInPocket, addKeysToPocket, dropFromPocket, actOn, change, open, showInLibrary]); // eslint-disable-line react-hooks/exhaustive-deps
};

export type ListingActions = ReturnType<typeof useListingActions>;
