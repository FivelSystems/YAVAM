import { useLayoutEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { X } from 'lucide-react';
import { SearchToken } from '../../../utils/search';

const GAP_PX = 6;
/** Room kept for typing beside the terms. */
const INPUT_WIDTH_PX = { desktop: 120, phone: 44 };

/** Shared with the filter panel, so a picked option looks like its term in the bar. */
export const termTone = (isExcluded: boolean) =>
    isExcluded ? 'bg-[color-mix(in_srgb,var(--danger)_15%,var(--surface))] text-danger border-danger/60' : 'bg-gloss text-accent-ink border-transparent shadow-gloss';

const termShape = 'h-8 md:h-7 shrink-0 inline-flex items-center rounded-lg border text-xs font-bold whitespace-nowrap';
const valueOf = (token: SearchToken) => token.raw.slice(token.raw.indexOf(':') + 1);

const TermText = ({ token }: { token: SearchToken }) => (
    <>
        <span className="font-semibold">{token.op === 'exclude' && '−'}{token.field}:</span>
        <span className="max-w-[12rem] truncate">{valueOf(token)}</span>
    </>
);

interface SearchTermProps {
    token: SearchToken;
    onFlip: () => void;
    onRemove: () => void;
}

/** One finished search term, written the way it can be typed. Pressing it switches between "only these" and "not these". */
export const SearchTerm = ({ token, onFlip, onRemove }: SearchTermProps) => {
    const isExcluded = token.op === 'exclude';
    const name = `${token.field} ${valueOf(token)}`;
    return (
        <span className={clsx(termShape, termTone(isExcluded))}>
            <button
                type="button"
                onClick={onFlip}
                aria-label={`${isExcluded ? 'Without' : 'Only'} ${name}. Press to switch`}
                title={isExcluded ? `Hiding ${name}. Press to show only these` : `Showing ${name}. Press to hide these instead`}
                className="h-full pl-2 inline-flex items-center"
            >
                <TermText token={token} />
            </button>
            <button type="button" onClick={onRemove} aria-label={`Remove ${token.raw}`} title="Remove" className="h-full px-1.5 opacity-70 hover:opacity-100">
                <X size={12} />
            </button>
        </span>
    );
};

export const FoldedTerms = ({ terms, onOpen }: { terms: SearchToken[]; onOpen: () => void }) => (
    <button
        type="button"
        onClick={onOpen}
        aria-label={`Show ${terms.length} more ${terms.length === 1 ? 'filter' : 'filters'}`}
        title={terms.map(term => term.raw).join('  ')}
        className={clsx(termShape, 'px-2 border-transparent bg-content/15 text-content tabular-nums')}
    >
        +{terms.length}
    </button>
);

/** Invisible copy of every term, which is where {@link useFoldedCount} reads their widths. */
export const TermRuler = ({ terms, rulerRef }: { terms: SearchToken[]; rulerRef: React.RefObject<HTMLDivElement> }) => (
    <div ref={rulerRef} aria-hidden="true" className="absolute w-0 h-0 overflow-hidden invisible flex">
        <span className={clsx(termShape, 'px-2')}>+{terms.length}</span>
        {terms.map(token => <span key={token.raw} className={clsx(termShape, 'pl-2')}><TermText token={token} /><span className="px-1.5"><X size={12} /></span></span>)}
    </div>
);

/** How many of the oldest terms must fold away so that the newest ones and the text field fit on one line. */
export const useFoldedCount = (terms: SearchToken[], isPhone: boolean, isTyping: boolean) => {
    const lineRef = useRef<HTMLDivElement>(null);
    const rulerRef = useRef<HTMLDivElement>(null);
    const [foldedCount, setFoldedCount] = useState(0);
    const termsKey = terms.map(term => term.raw).join(' ');

    useLayoutEffect(() => {
        const measure = () => {
            const lineWidth = lineRef.current?.clientWidth ?? 0;
            const [foldedWidth, ...termWidths] = Array.from(rulerRef.current?.children ?? [], el => (el as HTMLElement).offsetWidth + GAP_PX);
            if (!lineWidth || termWidths.length === 0) return setFoldedCount(0);
            // Words need the whole line on a phone.
            if (isPhone && isTyping) return setFoldedCount(termWidths.length);

            const room = lineWidth - (isPhone ? INPUT_WIDTH_PX.phone : INPUT_WIDTH_PX.desktop);
            if (termWidths.reduce((sum, width) => sum + width, 0) <= room) return setFoldedCount(0);

            const newestFirst = [...termWidths].reverse();
            let used = foldedWidth + newestFirst[0];
            if (used > room && termWidths.length > 1) return setFoldedCount(termWidths.length);
            let shown = 1;
            while (shown < newestFirst.length && used + newestFirst[shown] <= room) used += newestFirst[shown++];
            setFoldedCount(termWidths.length - shown);
        };
        measure();
        const observer = new ResizeObserver(measure);
        if (lineRef.current) observer.observe(lineRef.current);
        return () => observer.disconnect();
    }, [termsKey, isPhone, isTyping]);

    return { lineRef, rulerRef, foldedCount: Math.min(foldedCount, terms.length) };
};
