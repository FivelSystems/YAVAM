import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import clsx from 'clsx';
import { Button } from '../ui/Button';
import { AnchoredMenu } from '../ui/AnchoredMenu';
import { BottomSheet } from '../ui/BottomSheet';
import { PageJumpForm } from './PageJumpForm';
import { PAGINATION_STRINGS as strings } from '../../config/uiStrings';
import { FIRST_PAGE, clampPage, lastPage } from '../../utils/pagination';

/** Numbers and gaps together. The row keeps this length, so the arrows stay under the pointer while paging. */
const MAX_SLOTS = 7;
/** First or last page, the gap and the pages up to the middle slot. */
const EDGE_PAGES = MAX_SLOTS - 2;
const CONTROL_ICON_SIZE = 18;
const POPOVER_WIDTH_CLASS = 'w-64';
/** `Button` rings on every focus, which would leave an outline on the last clicked control. */
const KEYBOARD_FOCUS_ONLY = 'focus:ring-0 focus:ring-offset-0 focus-visible:ring-2 focus-visible:ring-blue-400';

interface PaginationProps {
    currentPage: number;
    totalItems: number;
    itemsPerPage: number;
    onChange: (page: number) => void;
}

type PageSlot = { kind: 'page'; page: number } | { kind: 'gap'; key: string };

const pageRange = (first: number, last: number): PageSlot[] =>
    Array.from({ length: last - first + 1 }, (_, offset) => ({ kind: 'page', page: first + offset }));

const buildPageSlots = (currentPage: number, totalPages: number): PageSlot[] => {
    if (totalPages <= MAX_SLOTS) return pageRange(FIRST_PAGE, totalPages);

    const first = pageRange(FIRST_PAGE, FIRST_PAGE);
    const last = pageRange(totalPages, totalPages);
    const gap = (key: string): PageSlot => ({ kind: 'gap', key });
    if (currentPage < EDGE_PAGES) return [...pageRange(FIRST_PAGE, EDGE_PAGES), gap('gap-end'), ...last];
    if (currentPage > totalPages - EDGE_PAGES + 1) return [...first, gap('gap-start'), ...pageRange(totalPages - EDGE_PAGES + 1, totalPages)];
    return [...first, gap('gap-start'), ...pageRange(currentPage - 1, currentPage + 1), gap('gap-end'), ...last];
};

/**
 * Page controls. Below `md` it is previous / next
 * around a tappable `Page N of M` that opens the jump sheet; from `md` up it
 * shows the item range and, centred, numbered buttons whose gaps open the jump popover.
 */
export const Pagination: React.FC<PaginationProps> = ({ currentPage, totalItems, itemsPerPage, onChange }) => {
    const totalPages = lastPage(totalItems, itemsPerPage);
    const [popoverAnchor, setPopoverAnchor] = useState<{ x: number; y: number } | null>(null);
    const [isSheetOpen, setIsSheetOpen] = useState(false);

    if (totalPages <= 1) return null;

    const numberFormat = new Intl.NumberFormat();
    const formattedPage = numberFormat.format(currentPage);
    const formattedTotalPages = numberFormat.format(totalPages);
    const firstItem = (currentPage - 1) * itemsPerPage + 1;
    const lastItem = Math.min(currentPage * itemsPerPage, totalItems);

    const jumpTo = (page: number) => {
        setPopoverAnchor(null);
        setIsSheetOpen(false);
        onChange(clampPage(page, totalItems, itemsPerPage));
    };

    const openPopover = (event: React.MouseEvent<HTMLButtonElement>) => {
        const { left, top } = event.currentTarget.getBoundingClientRect();
        setPopoverAnchor({ x: left, y: top });
    };

    const isFirst = currentPage <= FIRST_PAGE;
    const isLast = currentPage >= totalPages;

    const renderPageButton = (page: number) => {
        const isActive = page === currentPage;
        return (
            <Button
                key={page}
                size="icon"
                variant={isActive ? 'primary' : 'ghost'}
                onClick={() => onChange(page)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={strings.goToPageNumber(page)}
                className={clsx(KEYBOARD_FOCUS_ONLY, 'md:min-w-8 md:px-2 md:text-sm tabular-nums', isActive && 'font-semibold')}
            >
                {numberFormat.format(page)}
            </Button>
        );
    };

    return (
        <div className="md:grid md:grid-cols-[1fr_auto_1fr] items-center gap-4 w-full select-none">
            <p className="hidden md:block text-xs text-gray-400 whitespace-nowrap tabular-nums">
                {strings.itemRange(numberFormat.format(firstItem), numberFormat.format(lastItem), numberFormat.format(totalItems))}
            </p>
            <span className="sr-only" aria-live="polite">{strings.pageOf(formattedPage, formattedTotalPages)}</span>

            <nav aria-label={strings.navigationLabel} className="flex items-center justify-between gap-2 md:gap-1 w-full md:w-auto">
                <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => onChange(FIRST_PAGE)}
                    disabled={isFirst}
                    title={strings.firstPage}
                    aria-label={strings.firstPage}
                    className={clsx(KEYBOARD_FOCUS_ONLY, 'hidden md:inline-flex')}
                >
                    <ChevronsLeft size={CONTROL_ICON_SIZE} />
                </Button>
                <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => onChange(currentPage - 1)}
                    disabled={isFirst}
                    title={strings.previousPage}
                    aria-label={strings.previousPage}
                    className={KEYBOARD_FOCUS_ONLY}
                >
                    <ChevronLeft size={CONTROL_ICON_SIZE} />
                </Button>

                <Button
                    variant="ghost"
                    onClick={() => setIsSheetOpen(true)}
                    aria-label={strings.openJumpToPage(formattedPage, formattedTotalPages)}
                    aria-haspopup="dialog"
                    className="md:hidden h-11 flex-1 min-w-0 text-sm text-gray-200 tabular-nums"
                >
                    <span className="max-[359px]:hidden" aria-hidden="true">{strings.pageOf(formattedPage, formattedTotalPages)}</span>
                    <span className="min-[360px]:hidden" aria-hidden="true">{strings.compactPageOf(formattedPage, formattedTotalPages)}</span>
                </Button>

                <div className="hidden md:flex items-center gap-1">
                    {buildPageSlots(currentPage, totalPages).map(slot => slot.kind === 'page'
                        ? renderPageButton(slot.page)
                        : (
                            <Button
                                key={slot.key}
                                size="icon"
                                variant="ghost"
                                onClick={openPopover}
                                title={strings.jumpToPage}
                                aria-label={strings.jumpToPage}
                                aria-haspopup="dialog"
                                className={KEYBOARD_FOCUS_ONLY}
                            >
                                ...
                            </Button>
                        ))}
                </div>

                <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => onChange(currentPage + 1)}
                    disabled={isLast}
                    title={strings.nextPage}
                    aria-label={strings.nextPage}
                    className={KEYBOARD_FOCUS_ONLY}
                >
                    <ChevronRight size={CONTROL_ICON_SIZE} />
                </Button>
                <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => onChange(totalPages)}
                    disabled={isLast}
                    title={strings.lastPage}
                    aria-label={strings.lastPage}
                    className={clsx(KEYBOARD_FOCUS_ONLY, 'hidden md:inline-flex')}
                >
                    <ChevronsRight size={CONTROL_ICON_SIZE} />
                </Button>
            </nav>

            {popoverAnchor && (
                <AnchoredMenu
                    anchor={popoverAnchor}
                    onClose={() => setPopoverAnchor(null)}
                    role="dialog"
                    ariaLabel={strings.jumpTitle}
                    className={POPOVER_WIDTH_CLASS}
                >
                    <PageJumpForm currentPage={currentPage} totalPages={totalPages} onJump={jumpTo} />
                </AnchoredMenu>
            )}

            <BottomSheet isOpen={isSheetOpen} title={strings.jumpTitle} onClose={() => setIsSheetOpen(false)}>
                <PageJumpForm currentPage={currentPage} totalPages={totalPages} onJump={jumpTo} withSlider />
            </BottomSheet>
        </div>
    );
};
