import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import { Box, ChevronLeft, ChevronRight, Copy, LocateFixed, MoreHorizontal, Power, X } from 'lucide-react';
import { VarPackage } from '../../../types';
import { usePackageContext } from '../../../context/PackageContext';
import { useActionContext } from '../../../context/ActionContext';
import { useThumbnail } from '../../../hooks/useThumbnail';
import { useLiveRatingFavorite } from '../../../hooks/useLiveRatingFavorite';
import { RatingFavoriteControl } from '../../../components/ui/RatingFavoriteControl';
import { formatBytes } from '../../../utils/format';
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
const ICON_BUTTON = 'w-11 h-11 md:w-9 md:h-9 place-items-center rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 disabled:opacity-30 disabled:pointer-events-none transition-colors';
const ACTION_BUTTON = 'h-11 md:h-10 rounded-lg text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-50 transition-colors';
const NEUTRAL_ACTION = 'bg-gray-800 text-gray-200 hover:bg-gray-700';
const PRIMARY_ACTION = 'bg-blue-600 text-white hover:bg-blue-500';
const DANGER_ACTION = 'bg-red-600 text-white hover:bg-red-500';

const PanelHeader = ({ pkg, isOffScreen, onPrevious, onNext, onLocate, onClose }: PackageDetailsPanelProps) => (
    <header className="shrink-0 h-12 px-2 flex items-center gap-1">
        <button className={clsx(ICON_BUTTON, 'grid')} aria-label="Previous package" title="Previous package" disabled={!onPrevious} onClick={onPrevious}><ChevronLeft size={18} /></button>
        <button className={clsx(ICON_BUTTON, 'grid')} aria-label="Next package" title="Next package" disabled={!onNext} onClick={onNext}><ChevronRight size={18} /></button>
        <span className="flex-1" />
        <button
            className={clsx(ICON_BUTTON, 'hidden md:grid', isOffScreen && 'text-blue-400')}
            aria-label="Show in grid"
            title={isOffScreen ? 'Show in grid (it is on another page)' : 'Show in grid'}
            onClick={() => onLocate(pkg)}
        >
            <LocateFixed size={17} />
        </button>
        <button className={clsx(ICON_BUTTON, 'grid')} aria-label="Close details" title="Close details" onClick={onClose}><X size={18} /></button>
    </header>
);

const ContentsWithoutPreview = ({ items, isNameHidden }: { items: PackageContent[]; isNameHidden: boolean }) => {
    const sorted = [...items].sort((a, b) => a.type.localeCompare(b.type) || a.fileName.localeCompare(b.fileName));
    return (
        <details className="text-sm">
            <summary className="cursor-pointer py-1 text-gray-400 hover:text-white">
                {items.length === 1 ? '1 item' : `${items.length} items`} without a preview
            </summary>
            <ul className="mt-1 space-y-1">
                {sorted.map((item, index) => (
                    <li key={index} className="flex gap-3 text-xs">
                        <span className="w-16 shrink-0 text-gray-500">{item.type}</span>
                        <span className={clsx('min-w-0 truncate text-gray-300', isNameHidden && HIDDEN_TEXT)} title={isNameHidden ? undefined : item.fileName}>{item.fileName}</span>
                    </li>
                ))}
            </ul>
        </details>
    );
};

const PackageActions = ({ pkg, onShowMenu }: Pick<PackageDetailsPanelProps, 'pkg' | 'onShowMenu'>) => {
    const { togglePackage, handleDeleteClick, handleSingleResolve } = useActionContext();
    const [isToggling, setIsToggling] = useState(false);
    const problem = packageProblem(pkg);
    const toggleLabel = pkg.isEnabled ? 'Disable' : 'Enable';

    const toggle = async () => {
        setIsToggling(true);
        await togglePackage(pkg);
        setIsToggling(false);
    };

    const solutionFor = () => {
        switch (problem?.kind) {
            case 'corrupt': return { label: 'Delete…', className: DANGER_ACTION, run: () => handleDeleteClick(pkg, [pkg]) };
            case 'duplicate':
            case 'obsolete': return { label: 'Choose which to keep…', className: PRIMARY_ACTION, run: () => handleSingleResolve(pkg) };
            default: return null;
        }
    };
    const solution = solutionFor();

    return (
        <div className="flex gap-2">
            {solution && <button className={clsx(ACTION_BUTTON, 'flex-1', solution.className)} onClick={solution.run}>{solution.label}</button>}
            <button
                className={clsx(ACTION_BUTTON, solution ? 'w-11 md:w-10' : 'flex-1', pkg.isEnabled || solution ? NEUTRAL_ACTION : PRIMARY_ACTION)}
                aria-label={toggleLabel}
                title={toggleLabel}
                disabled={isToggling}
                onClick={toggle}
            >
                <Power size={17} />{!solution && toggleLabel}
            </button>
            <button
                className={clsx(ACTION_BUTTON, NEUTRAL_ACTION, 'w-11 md:w-10')}
                aria-label="More actions"
                title="More actions"
                onClick={e => {
                    const { left, bottom } = e.currentTarget.getBoundingClientRect();
                    onShowMenu(pkg, { x: left, y: bottom + 4 });
                }}
            >
                <MoreHorizontal size={18} />
            </button>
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

    const facts = [pkg.meta.version && `v${pkg.meta.version}`, formatBytes(pkg.size), pkg.type, pkg.licenseType || 'No license'].filter(Boolean);
    const relatedProps = {
        privacy,
        onItemClick: onRelatedClick,
        onItemContextMenu: (related: VarPackage, e: React.MouseEvent) => onShowMenu(related, { x: e.clientX, y: e.clientY }),
    };

    return (
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:px-4">
            <div className="aspect-square w-full md:max-h-[44vh] md:rounded-xl overflow-hidden bg-gray-950">
                {selected ? (
                    <button className="block w-full h-full cursor-zoom-in" aria-label="See it larger" onClick={() => setIsViewerOpen(true)}>
                        <img src={selected.src} alt="" style={blurStyle} className={clsx('w-full h-full object-cover', censorThumbnails && 'scale-110')} />
                    </button>
                ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-gray-600">
                        <Box size={32} className="mb-2 opacity-50" />
                        <span className="text-xs">No preview</span>
                    </div>
                )}
            </div>

            <div className="px-4 md:px-0 pt-4 space-y-5">
                <section className="space-y-1.5">
                    <h2 className={clsx('text-lg font-bold leading-tight text-white break-words', hidePackageNames && HIDDEN_TEXT)}>{pkg.meta.packageName || pkg.fileName}</h2>
                    <p className="text-sm text-gray-400">
                        {pkg.meta.creator && (
                            <>
                                <button
                                    className={clsx('hover:underline', isCreatorFiltered ? 'text-blue-400' : 'text-gray-200', hideCreatorNames && HIDDEN_TEXT)}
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
                    <div role="note" className={clsx('border-l-2 pl-3 text-sm', problem.className)}>
                        <p className="flex items-center gap-1.5 font-semibold"><problem.icon size={14} />{problem.label}</p>
                        <p className="text-gray-400">{problem.note}</p>
                    </div>
                )}

                {previews.length > 1 && (
                    <section aria-label="Previews" className="space-y-1.5">
                        <div className="flex gap-2 overflow-x-auto custom-scrollbar p-0.5 pb-1.5">
                            {previews.map((preview, index) => (
                                <button
                                    key={index}
                                    aria-label={`Preview ${index + 1}`}
                                    aria-pressed={index === selectedIndex}
                                    title={preview.caption || preview.alt}
                                    onClick={() => setSelectedIndex(index)}
                                    className={clsx('w-16 h-16 shrink-0 rounded-lg overflow-hidden bg-gray-950 ring-2 transition-shadow', index === selectedIndex ? 'ring-blue-500' : 'ring-transparent hover:ring-gray-600')}
                                >
                                    <img src={preview.src} alt="" style={blurStyle} className="w-full h-full object-cover" />
                                </button>
                            ))}
                        </div>
                        {selected?.caption && <p className="text-xs text-gray-400 truncate">{selected.caption}</p>}
                    </section>
                )}
                {contentsState === 'failed' && !pkg.isCorrupt && <p className="text-xs text-gray-500">The contents of this package could not be read.</p>}

                <DependencyGroup title="Dependencies" items={dependencies} emptyMessage="No dependencies." {...relatedProps} />
                <DependencyGroup title="Used by" items={dependents} emptyMessage="No package depends on it." {...relatedProps} />

                <section className="space-y-2">
                    <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">About</h3>
                    {pkg.meta.description && !hidePackageNames && <p className="text-sm text-gray-300 leading-relaxed whitespace-pre-wrap break-words">{pkg.meta.description}</p>}
                    {withoutPreview.length > 0 && <ContentsWithoutPreview items={withoutPreview} isNameHidden={hidePackageNames} />}
                    <div className="flex items-start gap-1 text-xs text-gray-500">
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
        className="fixed inset-0 w-full z-50 md:absolute md:left-auto md:w-[400px] md:z-20 md:shadow-2xl min-[1100px]:relative min-[1100px]:shadow-none min-[1600px]:w-[440px] shrink-0 flex flex-col bg-gray-900 md:border-l border-gray-800"
    >
        <PanelHeader {...props} />
        <PackageDetails key={props.pkg.filePath} {...props} />
    </motion.aside>
);
