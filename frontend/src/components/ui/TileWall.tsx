import { ReactNode, RefObject, useLayoutEffect, useRef, useState } from 'react';

const WIDEST = 8;
const columnsFor = (width: number) => (!width || width >= 820 ? WIDEST : width < 700 ? 4 : 6);

/** Even counts, because cards are most often two or four tiles wide. */
const useColumns = (box: RefObject<HTMLElement>) => {
    const [columns, setColumns] = useState(WIDEST);
    useLayoutEffect(() => {
        const element = box.current;
        if (!element) return;
        const measure = () => setColumns(columnsFor(element.clientWidth));
        const observer = new ResizeObserver(measure);
        measure();
        observer.observe(element);
        return () => observer.disconnect();
    }, [box]);
    return columns;
};

interface TileWallProps {
    children: (columns: number) => ReactNode;
    /** Below all tiles, over the full width. */
    footer?: ReactNode;
}

/** Tiles of one size, as many side by side as fit. Cards that hold several span that many columns. */
export const TileWall = ({ children, footer }: TileWallProps) => {
    const box = useRef<HTMLDivElement>(null);
    const columns = useColumns(box);
    return (
        <div ref={box} className="grid items-start gap-[var(--gap)] py-1.5 [--gap:18px] max-md:[--gap:14px]" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {children(columns)}
            {footer && <div className="col-span-full grid justify-items-center text-sm text-soft">{footer}</div>}
        </div>
    );
};

/** A card around tiles that belong together. */
export const TILE_CARD = 'grid gap-x-[var(--gap)] gap-y-3 -m-1.5 p-1.5 rounded-2xl bg-content/5 shadow-[inset_0_1.5px_0_rgb(255_255_255_/_.09)]';
