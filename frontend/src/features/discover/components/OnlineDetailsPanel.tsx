import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { ArrowUpCircle, Download, ExternalLink, FolderInput, FolderPlus, Loader2, LocateFixed, Lock, LucideIcon, MoreHorizontal, PocketKnife } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { useLibraryContext } from '../../../context/LibraryContext';
import { describeOnline, isHubDown, Needed, OnlineDetail, OnlineListing, openWebPage } from '../../../services/discover';
import { isHost } from '../../../services/host';
import { formatBytes } from '../../../utils/format';
import { describeBackendError } from '../../../utils/passwordRules';
import { toggleToken } from '../../../utils/search';
import { CardPrivacy } from '../../library/components/card/cardTypes';
import { RELATION_PICTURE, RelationRow } from '../../library/components/RelationRow';
import { ACTION_SIZE, AmbientLight, DETAILS_SCROLL, DetailsNote, DetailsShell, PICTURE_AREA, SQUARE_ACTION } from '../../library/details/DetailsShell';
import { useLibraryWindow } from '../../library-manager/LibraryWindowContext';
import { PlanPicture } from '../../pocket/components/PlanPicture';
import { captionOf, isInstallable, isInstalled, offerLabel } from '../describeListing';
import { useDiscover } from '../DiscoverContext';
import { ListingActions, useShowInLibrary } from '../useListingActions';
import { useLibraryRevision } from '../useOnlinePage';

const HIDDEN_TEXT = 'opacity-0 select-none';
const TEXT_LINK = 'inline-flex items-center gap-1.5 text-sm text-accent-text hover:underline';

/** Loads what the grid does not know. The listing that was clicked stays on screen meanwhile. */
const useDetail = (id: string, library: string) => {
    const revision = useLibraryRevision();
    const [answer, setAnswer] = useState<{ id: string; detail: OnlineDetail | null; error: unknown }>({ id: '', detail: null, error: null });
    useEffect(() => {
        let isCurrent = true;
        describeOnline(library, id)
            .then(detail => { if (isCurrent) setAnswer({ id, detail, error: null }); })
            .catch(error => { if (isCurrent) setAnswer({ id, detail: null, error }); });
        return () => { isCurrent = false; };
    }, [id, library, revision]);
    return answer.id === id ? answer : { detail: null, error: null };
};

interface PartProps {
    listing: OnlineListing;
    actions: ListingActions;
    isDownloading: boolean;
}

const MainButton = ({ listing, actions, isDownloading }: PartProps) => {
    const { libraries, nameOf } = useLibraryContext();
    const { open: openLibraryWindow } = useLibraryWindow();
    const button = (Icon: LucideIcon | null, label: string, run?: () => void, isMain = true) => (
        <Button variant={isMain ? 'primary' : 'secondary'} className={clsx(ACTION_SIZE, 'flex-1 min-w-0')} disabled={!run} onClick={run}>{Icon && <Icon size={18} className="shrink-0" />}<span className="truncate">{label}</span></Button>
    );

    if (isDownloading) return button(Download, 'Downloading…', undefined, false);
    if (isInstalled(listing)) return button(LocateFixed, `Show in ${nameOf(listing.installedIn[0])}`, () => actions.showLocal(listing), false);
    if (!isInstallable(listing)) return button(ExternalLink, 'Open its page', () => openWebPage(listing.pageUrl));
    if (actions.canInstall) return button(FolderInput, listing.hasUpdate ? `Install v${listing.version}…` : 'Install…', () => actions.install([listing]));
    if (isHost() && libraries.length === 0) return button(FolderPlus, 'Add a library first…', () => openLibraryWindow('add'));
    return button(null, 'Installing is off for this device', undefined, false);
};

const Notes = ({ listing }: { listing: OnlineListing }) => {
    const isHere = isInstalled(listing);
    return (
        <>
            {listing.hasUpdate && <DetailsNote Icon={ArrowUpCircle} title="Update" className="text-accent-text">You have v{listing.installedVersion}. It stays after installing this one, and Cleanup can remove it.</DetailsNote>}
            {!isHere && !listing.canDownload && (
                <DetailsNote Icon={ExternalLink} title={offerLabel(listing)}>
                    {listing.price === 'free' ? 'The VaM Hub does not have the file itself. Download it from where its page leads' : 'Pay for it and download it where its page leads'}, then put the file into a library.
                </DetailsNote>
            )}
            {!isHere && listing.canDownload && listing.price !== 'free' && <DetailsNote Icon={Lock} title={offerLabel(listing)}>It is marked as paid, but the VaM Hub offers the file.</DetailsNote>}
        </>
    );
};

const Dependency = ({ need, privacy }: { need: Needed; privacy: CardPrivacy }) => {
    const { nameOf } = useLibraryContext();
    const { open } = useDiscover();
    const showInLibrary = useShowInLibrary();
    const isOnline = need.id !== '' && !need.filePath;
    const place = need.filePath ? `In ${nameOf(need.library)}` : need.canDownload ? formatBytes(need.size) : '';
    return (
        <RelationRow
            picture={<PlanPicture pkg={{ filePath: need.filePath, online: isOnline ? { id: need.id, resourceId: 0, imageUrl: need.imageUrl, canDownload: need.canDownload } : undefined }} privacy={privacy} className={RELATION_PICTURE} iconSize={16} />}
            name={need.packageName}
            creator={need.creator}
            version={need.isOtherVersion ? 'another version' : ''}
            title={need.declared}
            status={place ? <span className="max-w-[45%] truncate text-muted">{place}</span> : isOnline ? <span className="text-soft">External</span> : <span className="font-medium text-danger">Not found</span>}
            privacy={privacy}
            onClick={need.filePath ? () => showInLibrary(need.filePath, need.library) : isOnline ? () => open(need.id) : undefined}
        />
    );
};

const SectionTitle = ({ title, count }: { title: string; count?: number }) => <h3 className="text-[15px] font-medium flex items-baseline gap-2">{title}{count ? <span className="text-muted">{count}</span> : null}</h3>;

interface OnlineDetailsPanelProps {
    id: string;
    /** What the grid knows about it. Absent when it was opened from somewhere else. */
    listing?: OnlineListing;
    privacy: CardPrivacy;
    downloading: ReadonlySet<string>;
    actions: ListingActions;
    onPrevious?: () => void;
    onNext?: () => void;
    onClose: () => void;
    onShowMenu: (listing: OnlineListing, anchor: { x: number; y: number }) => void;
}

/** Details of one online package, with the same parts in the same order as for one in the library. */
export const OnlineDetailsPanel = ({ id, listing: known, privacy, downloading, actions, onPrevious, onNext, onClose, onShowMenu }: OnlineDetailsPanelProps) => {
    const { activeLibraryPath } = useLibraryContext();
    const { query, setQuery } = useDiscover();
    const showInLibrary = useShowInLibrary();
    const { detail, error } = useDetail(id, activeLibraryPath);
    const shown = detail ?? known;

    const body = shown ? (
        <div key={id} className={DETAILS_SCROLL}>
            <div className={PICTURE_AREA}><PlanPicture pkg={{ filePath: '', online: { ...shown } }} privacy={privacy} className="w-full h-full" iconSize={32} /></div>
            <div className="px-4 md:px-0 pt-4 space-y-[18px]">
                <section className="flex flex-col items-center gap-1 text-center">
                    <h2 className={clsx('max-w-full text-[26px] leading-8 font-semibold text-content [overflow-wrap:anywhere]', privacy.hidePackageNames && HIDDEN_TEXT)}>{shown.title}</h2>
                    <p className="text-sm text-soft">
                        <button className={clsx('text-content hover:underline', privacy.hideCreatorNames && HIDDEN_TEXT)} title="Show only packages by this creator" onClick={() => setQuery(toggleToken(query, 'creator', shown.creator))}>{shown.creator}</button>
                        {[captionOf(shown).meta.version && `v${captionOf(shown).meta.version}`, shown.size > 0 && formatBytes(shown.size), shown.type, shown.licenseType].filter(Boolean).map(fact => ` · ${fact}`).join('')}
                    </p>
                    {shown.downloads > 0 && <p className="text-[13px] text-muted">{shown.downloads.toLocaleString()} downloads on the VaM Hub</p>}
                </section>

                <div className="flex items-center gap-2.5">
                    <MainButton listing={shown} actions={actions} isDownloading={downloading.has(shown.fileName.toLowerCase())} />
                    {actions.canPocket(shown) && (
                        <Button
                            variant="secondary"
                            aria-label={actions.isPocketed(shown) ? 'Take out of the pocket' : 'Add to pocket'}
                            aria-pressed={actions.isPocketed(shown)}
                            title={actions.isPocketed(shown) ? 'Take out of the pocket' : 'Add to pocket'}
                            className={clsx(ACTION_SIZE, SQUARE_ACTION, actions.isPocketed(shown) && 'text-accent-text')}
                            onClick={() => actions.togglePocket(shown)}
                        >
                            <PocketKnife size={19} />
                        </Button>
                    )}
                    <Button
                        variant="secondary"
                        aria-label="More actions"
                        title="More actions"
                        className={clsx(ACTION_SIZE, SQUARE_ACTION)}
                        onClick={e => { const { left, bottom } = e.currentTarget.getBoundingClientRect(); onShowMenu(shown, { x: left, y: bottom + 4 }); }}
                    >
                        <MoreHorizontal size={18} />
                    </Button>
                </div>

                <Notes listing={shown} />

                {detail && detail.missingFor.length > 0 && (
                    <section aria-label="Missing for" className="space-y-2">
                        <SectionTitle title="Missing for" count={detail.neededBy} />
                        {detail.missingFor.map(user => (
                            <RelationRow key={user.filePath} picture={<PlanPicture pkg={user} privacy={privacy} className={RELATION_PICTURE} iconSize={16} />} name={user.packageName} creator={user.creator} version={user.version} privacy={privacy} onClick={() => showInLibrary(user.filePath, activeLibraryPath)} />
                        ))}
                    </section>
                )}

                {shown.fileName && (
                    <section aria-label="Dependencies" className="space-y-2">
                        <SectionTitle title="Dependencies" count={detail?.dependencies.length} />
                        {detail ? (
                            detail.dependencies.length === 0 ? <p className="text-sm text-muted">No dependencies.</p> : <div>{detail.dependencies.map(need => <Dependency key={need.declared} need={need} privacy={privacy} />)}</div>
                        ) : error ? <p role="alert" className="text-sm text-muted">{isHubDown(error) ? 'The VaM Hub isn’t answering, so they are not known right now.' : describeBackendError(error)}</p>
                        : <p role="status" className="flex items-center gap-2 text-sm text-muted"><Loader2 size={14} className="animate-spin" />Looking…</p>}
                    </section>
                )}

                <section className="space-y-2">
                    <SectionTitle title="About" />
                    {shown.tagLine && !privacy.hidePackageNames && <p className="text-sm text-soft leading-relaxed break-words">{shown.tagLine}</p>}
                    <button className={TEXT_LINK} onClick={() => openWebPage(shown.pageUrl)}>Open its page on the VaM Hub<ExternalLink size={13} /></button>
                </section>
            </div>
        </div>
    ) : (
        <div className="flex-1 grid place-content-center justify-items-center gap-3 p-6 text-center text-sm text-soft">
            {error ? <p role="alert">{isHubDown(error) ? 'The VaM Hub isn’t answering.' : describeBackendError(error)}</p> : <Loader2 size={26} aria-label="Loading" className="animate-spin text-accent-text" />}
        </div>
    );

    return (
        <DetailsShell onPrevious={onPrevious} onNext={onNext} onClose={onClose}>
            {shown?.imageUrl && !privacy.censorThumbnails && <AmbientLight source={shown.imageUrl} />}
            {body}
        </DetailsShell>
    );
};
