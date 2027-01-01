import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import { Box, ChevronLeft, ChevronRight, Copy, LocateFixed, MoreHorizontal, PocketKnife, Power, X } from 'lucide-react';
import { VarPackage } from '../../../types';
import { usePackageContext } from '../../../context/PackageContext';
import { useActionContext } from '../../../context/ActionContext';
import { useLibraryContext } from '../../../context/LibraryContext';
import { useLibraryAccess } from '../../../hooks/useLibraryAccess';
import { useThumbnail } from '../../../hooks/useThumbnail';
import { useLiveRatingFavorite } from '../../../hooks/useLiveRatingFavorite';
import { Button } from '../../../components/ui/Button';
import { RatingFavoriteControl } from '../../../components/ui/RatingFavoriteControl';
import { formatBytes } from '../../../utils/format';
import { findIdenticalCopies } from '../../../utils/packageCopies';
import { usePocket } from '../../pocket/PocketContext';
import { DependencyGroup } from '../components/DependencyGroup';
import { CarouselImage, ImageCarouselModal } from '../components/ImageCarouselModal';
import { getBlurStyle } from '../utils';
import { PackageContent, usePackageContents } from './usePackageContents';
import { packageProblem } from './packageProblem';
import { useRelatedPackages } from './useRelatedPackages';

export interface PanelPrivacy {
    censorThumbnails: boolean;
    blurAmount: number;
    hidePackageNames: boolean;
    hideCreatorNames: boolean;
}

interface PackageDetailsPanelProps {
    pkg: VarPackage;
    privacy: PanelPrivacy;
    /** The package is not on the page of the grid that is showing. */
    isOffScreen: boolean;
    isCreatorFiltered: boolean;
    /** Undefined at the start of the list. */
    onPrevious?: () => void;
    /** Undefined at the end of the list. */
    onNext?: () => void;
    onClose: () => void;
    onLocate: (pkg: VarPackage) => void;
    onToggleCreatorFilter: (creator: string) => void;
    onRelatedClick: (targetId: string) => void;
    onShowMenu: (pkg: VarPackage, position: { x: number; y: number }) => void;
}

const HIDDEN_TEXT = 'opacity-0 select-none';
const ICON_BUTTON = 'w-11 h-11 md:w-9 md:h-9 place-items-center rounded-full text-soft hover:text-content hover:bg-content/10 disabled:opacity-30 disabled:pointer-events-none transition duration-200 ease-spring playful:hover:scale-110';
const ACTION_SIZE = 'h-12 rounded-pill text-base';
const SQUARE_ACTION = 'w-12 px-0 shrink-0';

const PanelHeader = ({ pkg, isOffScreen, onPrevious, onNext, onLocate, onClose }: PackageDetailsPanelProps) => (
    <header className="relative shrink-0 h-[54px] px-3 flex items-center gap-1">
        <button className={clsx(ICON_BUTTON, 'grid')} aria-label="Previous package" title="Previous package" disabled={!onPrevious} onClick={onPrevious}><ChevronLeft size={18} /></button>
        <button className={clsx(ICON_BUTTON, 'grid')} aria-label="Next package" title="Next package" disabled={!onNext} onClick={onNext}><ChevronRight size={18} /></button>
        <span className="flex-1" />
        <button
            className={clsx(ICON_BUTTON, 'hidden md:grid', isOffScreen && 'text-accent-text')}
            aria-label="Show in grid"
            title={isOffScreen ? 'Show in grid (it is on another page)' : 'Show in grid'}
            onClick={() => onLocate(pkg)}
        >
            <LocateFixed size={17} />
        </button>
        <button className={clsx(ICON_BUTTON, 'grid')} aria-label="Close details" title="Close details" onClick={onClose}><X size={18} /></button>
    </header>
);

/** The open image lights the panel from behind. Blurred small and scaled up, which is far cheaper to draw than a large blur. */
const AmbientLight = ({ source }: { source: string }) => (
    <img src={source} alt="" aria-hidden="true" className="absolute -z-10 -top-5 left-1/2 w-[110px] h-[130px] -ml-[55px] object-cover origin-top scale-[5] blur-[14px] saturate-150 opacity-40 pointer-events-none" />
);

const ContentsWithoutPreview = ({ items, isNameHidden }: { items: PackageContent[]; isNameHidden: boolean }) => {
    const sorted = [...items].sort((a, b) => a.type.localeCompare(b.type) || a.fileName.localeCompare(b.fileName));
    return (
        <details className="text-sm">
            <summary className="cursor-pointer py-1 text-soft hover:text-content">
                {items.length === 1 ? '1 item' : `${items.length} items`} without a preview
            </summary>
            <ul className="mt-1 space-y-1">
                {sorted.map((item, index) => (
                    <li key={index} className="flex gap-3 text-xs">
                        <span className="w-16 shrink-0 text-muted">{item.type}</span>
                        <span className={clsx('min-w-0 truncate text-soft', isNameHidden && HIDDEN_TEXT)} title={isNameHidden ? undefined : item.fileName}>{item.fileName}</span>
                    </li>
                ))}
            </ul>
        </details>
    );
};

const PackageActions = ({ pkg, onShowMenu }: Pick<PackageDetailsPanelProps, 'pkg' | 'onShowMenu'>) => {
    const { togglePackage } = useActionContext();
    const { packages } = usePackageContext();
    const { libraryOf } = useLibraryContext();
    const access = useLibraryAccess();
    const { act, isInPocket, addToPocket, dropFromPocket } = usePocket();
    const library = libraryOf(pkg.filePath);
    const canEdit = access.canEdit(library);
    const isPocketed = isInPocket(pkg);
    const pocketLabel = isPocketed ? 'Take out of the pocket' : 'Add to pocket';
    const [isToggling, setIsToggling] = useState(false);
    const problem = packageProblem(pkg);
    const toggleLabel = pkg.isEnabled ? 'Disable' : 'Enable';

    const toggle = async () => {
        setIsToggling(true);
        await togglePackage(pkg);
        setIsToggling(false);
    };

    const solutionFor = (): { label: string; variant: 'primary' | 'dangerFill'; run: () => void } | null => {
        if (!canEdit) return null;
        switch (problem?.kind) {
            case 'corrupt': return { label: 'Delete…', variant: 'dangerFill', run: () => act('delete', [pkg]) };
            case 'duplicate': return { label: 'Keep only this copy…', variant: 'primary', run: () => act('delete', findIdenticalCopies(pkg, packages).filter(copy => libraryOf(copy.filePath) === library)) };
            case 'obsolete': return { label: `Delete v${pkg.meta.version}…`, variant: 'primary', run: () => act('delete', [pkg]) };
            default: return null;
        }
    };
    const solution = solutionFor();

    return (
        <div className="flex items-center gap-2.5">
            {solution && <Button variant={solution.variant} className={clsx(ACTION_SIZE, 'flex-1')} onClick={solution.run}>{solution.label}</Button>}
            {canEdit && !pkg.isCorrupt && <Button
                variant={pkg.isEnabled || solution ? 'secondary' : 'primary'}
                className={clsx(ACTION_SIZE, solution ? SQUARE_ACTION : 'flex-1')}
                aria-label={toggleLabel}
                title={toggleLabel}
                disabled={isToggling}
                onClick={toggle}
            >
                <Power size={18} />{!solution && toggleLabel}
            </Button>}
            {(canEdit || access.canDownload(library) || isPocketed) && <Button
                variant="secondary"
                aria-label={pocketLabel}
                aria-pressed={isPocketed}
                title={pocketLabel}
                className={clsx(ACTION_SIZE, SQUARE_ACTION, isPocketed && 'text-accent-text')}
                onClick={() => (isPocketed ? dropFromPocket([pkg.filePath]) : addToPocket([pkg]))}
            >
                <PocketKnife size={19} />
            </Button>}
            <Button
                variant="secondary"
                className={clsx(ACTION_SIZE, SQUARE_ACTION)}
                aria-label="More actions"
                title="More actions"
                onClick={e => {
                    const { left, bottom } = e.currentTarget.getBoundingClientRect();
                    onShowMenu(pkg, { x: left, y: bottom + 4 });
                }}
            >
                <MoreHorizontal size={18} />
            </Button>
        </div>
    );
};

const PackageDetails = ({ pkg, privacy, isCreatorFiltered, onToggleCreatorFilter, onRelatedClick, onShowMenu }: PackageDetailsPanelProps) => {
    const { packages } = usePackageContext();
    const { setPackageRating, setPackageFavorite, handleCopyPath } = useActionContext();
    const { rating, isFavorite, rate, toggleFavorite } = useLiveRatingFavorite(pkg, setPackageRating, setPackageFavorite);
    const { contents, state: contentsState } = usePackageContents(pkg.filePath);
    const { dependencies, dependents } = useRelatedPackages(pkg, packages);
    const thumbnail = useThumbnail(pkg);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [isViewerOpen, setIsViewerOpen] = useState(false);

    const { censorThumbnails, blurAmount, hidePackageNames, hideCreatorNames } = privacy;
    const blurStyle = getBlurStyle(censorThumbnails, blurAmount);
    const problem = packageProblem(pkg);

    const previews = useMemo<(CarouselImage & { caption: string })[]>(() => [
        ...(thumbnail ? [{ src: thumbnail, alt: 'Package image', caption: '' }] : []),
        ...contents.filter(item => item.thumbnailBase64).map(item => ({
            src: `data:image/jpeg;base64,${item.thumbnailBase64}`,
            alt: hidePackageNames ? item.type : item.fileName,
            caption: hidePackageNames ? item.type : `${item.type} · ${item.fileName}`,
        })),
    ], [thumbnail, contents, hidePackageNames]);
    const withoutPreview = useMemo(() => contents.filter(item => !item.thumbnailBase64), [contents]);
    const selected = previews[selectedIndex];

    const facts = [pkg.meta.version && `v${pkg.meta.version}`, formatBytes(pkg.size), pkg.type, pkg.licenseType || 'No license', pkg.libraryName && `in ${pkg.libraryName}`].filter(Boolean);
    const relatedProps = {
        privacy,
        onItemClick: onRelatedClick,
        onItemContextMenu: (related: VarPackage, e: React.MouseEvent) => onShowMenu(related, { x: e.clientX, y: e.clientY }),
    };

    return (
        <>
            {selected && !censorThumbnails && <AmbientLight source={selected.src} />}
            <div className="relative flex-1 min-h-0 overflow-y-auto custom-scrollbar pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:px-[18px]">
                <div className="relative aspect-square w-full md:max-h-[44vh] md:rounded-[calc(26px*var(--round))] overflow-hidden bg-raised shadow-picture">
                    {selected ? (
                        <button className="block w-full h-full cursor-zoom-in" aria-label="See it larger" onClick={() => setIsViewerOpen(true)}>
                            <img src={selected.src} alt="" style={blurStyle} className={clsx('w-full h-full object-cover', censorThumbnails && 'scale-125')} />
                        </button>
                    ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-hatch text-muted">
                            <Box size={32} className="mb-2 opacity-50" />
                            <span className="text-xs">No preview</span>
                        </div>
                    )}
                </div>

                <div className="px-4 md:px-0 pt-4 space-y-[18px]">
                    <section className="flex flex-col items-center gap-1 text-center">
                        <h2 className={clsx('max-w-full text-[26px] leading-8 font-semibold text-content [overflow-wrap:anywhere]', hidePackageNames && HIDDEN_TEXT)}>{pkg.meta.packageName || pkg.fileName}</h2>
                        <p className="text-sm text-soft">
                            {pkg.meta.creator && (
                                <>
                                    <button
                                        className={clsx('hover:underline', isCreatorFiltered ? 'text-accent-text' : 'text-content', hideCreatorNames && HIDDEN_TEXT)}
                                        aria-pressed={isCreatorFiltered}
                                        title={isCreatorFiltered ? 'Stop filtering by this creator' : 'Show only packages by this creator'}
                                        onClick={() => onToggleCreatorFilter(pkg.meta.creator)}
                                    >
                                        {pkg.meta.creator}
                                    </button>
                                    {' · '}
                                </>
                        )}
                        {facts.join(' · ')}
                    </p>
                    <RatingFavoriteControl rating={rating} isFavorite={isFavorite} onRate={rate} onToggleFavorite={toggleFavorite} size={18} />
                </section>

                <PackageActions pkg={pkg} onShowMenu={onShowMenu} />

                {problem && (
                    <div role="note" className="rounded-lg bg-content/10 px-4 py-3 text-sm">
                        <p className={clsx('flex items-center gap-1.5 font-display font-semibold', problem.className)}><problem.icon size={14} />{problem.label}</p>
                        <p className="text-soft">{problem.note}</p>
                    </div>
                )}

                {previews.length > 1 && (
                    <section aria-label="Previews" className="space-y-1.5">
                        <div className="flex gap-2 overflow-x-auto custom-scrollbar p-1 pb-1.5 [justify-content:safe_center]">
                            {previews.map((preview, index) => (
                                <button
                                    key={index}
                                    aria-label={`Preview ${index + 1}`}
                                    aria-pressed={index === selectedIndex}
                                    title={preview.caption || preview.alt}
                                    onClick={() => setSelectedIndex(index)}
                                    className={clsx('w-16 h-16 shrink-0 rounded-lg overflow-hidden bg-raised outline-content transition duration-200 ease-spring playful:hover:-translate-y-0.5', index === selectedIndex ? 'outline outline-[3px]' : 'opacity-80 hover:opacity-100')}
                                >
                                    <img src={preview.src} alt="" style={blurStyle} className="w-full h-full object-cover" />
                                </button>
                            ))}
                        </div>
                        {selected?.caption && <p className="text-xs text-soft text-center truncate">{selected.caption}</p>}
                    </section>
                )}
                {contentsState === 'failed' && !pkg.isCorrupt && <p className="text-xs text-muted">The contents of this package could not be read.</p>}

                <DependencyGroup title="Dependencies" items={dependencies} emptyMessage="No dependencies." {...relatedProps} />
                <DependencyGroup title="Used by" items={dependents} emptyMessage="No package depends on it." {...relatedProps} />

                <section className="space-y-2">
                    <h3 className="text-[15px] font-medium">About</h3>
                    {pkg.meta.description && !hidePackageNames && <p className="text-sm text-soft leading-relaxed whitespace-pre-wrap break-words">{pkg.meta.description}</p>}
                    {withoutPreview.length > 0 && <ContentsWithoutPreview items={withoutPreview} isNameHidden={hidePackageNames} />}
                    <div className="flex items-start gap-1 text-xs text-muted">
                        <span className={clsx('flex-1 min-w-0 break-all pt-1.5', (hidePackageNames || hideCreatorNames) && HIDDEN_TEXT)}>{pkg.filePath}</span>
                        <button className={clsx(ICON_BUTTON, 'grid shrink-0 -mt-1')} aria-label="Copy file path" title="Copy file path" onClick={() => handleCopyPath(pkg)}><Copy size={14} /></button>
                    </div>
                </section>
            </div>

            <ImageCarouselModal
                images={previews}
                isOpen={isViewerOpen}
                initialIndex={selectedIndex}
                onClose={() => setIsViewerOpen(false)}
                censorThumbnails={censorThumbnails}
                blurAmount={blurAmount}
            />
        </div>
        </>
    );
};

/** Details of one package: docked beside the grid, over it in narrow windows, and full screen on phones. */
export const PackageDetailsPanel = (props: PackageDetailsPanelProps) => (
    <motion.aside
        aria-label="Package details"
        initial={{ x: 32, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 32, opacity: 0 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="fixed inset-0 w-full z-50 md:absolute md:inset-y-3 md:left-auto md:right-3 md:w-[400px] md:z-20 md:rounded-3xl min-[1100px]:relative min-[1100px]:inset-auto min-[1100px]:my-3 min-[1100px]:mr-3 min-[1600px]:w-[440px] isolate shrink-0 flex flex-col overflow-hidden bg-surface md:shadow-panel"
    >
        <PanelHeader {...props} />
        <PackageDetails key={props.pkg.filePath} {...props} />
    </motion.aside>
);
