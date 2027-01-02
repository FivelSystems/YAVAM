import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { VarPackage } from '../../types';
import { fakePocket, fullAccess } from '../../test/fakePocket';
import CardGrid from './CardGrid';

vi.mock('../pocket/PocketContext', () => ({ usePocket: () => fakePocket }));
vi.mock('../../context/LibraryContext', () => ({ useLibraryContext: () => ({ libraryOf: () => 'C:/lib' }) }));
vi.mock('../../hooks/useLibraryAccess', () => ({ useLibraryAccess: () => fullAccess }));

const noop = () => {};

describe('CardGrid columns', () => {
    afterEach(() => vi.unstubAllGlobals());

    const columnsWhen = ({ isPhone }: { isPhone: boolean }) => {
        vi.stubGlobal('matchMedia', () => ({ matches: isPhone, addEventListener: noop, removeEventListener: noop }));
        const pkg = {
            filePath: 'C:/lib/Creator.Look.1.var', fileName: 'Creator.Look.1.var', size: 1, isEnabled: true, hasThumbnail: false,
            missingDeps: [], meta: { creator: 'Creator', packageName: 'Look', version: '1' },
        } as unknown as VarPackage;
        render(
            <CardGrid
                packages={[pkg]}
                totalCount={1}
                onContextMenu={noop}
                onSelect={noop}
                onRate={noop}
                onToggleFavorite={noop}
                onOpenActionSheet={noop}
                viewMode="grid"
                gridSize={300}
            />
        );
        return document.getElementById(`pkg-${pkg.filePath}`)?.parentElement?.style.gridTemplateColumns;
    };

    it('shows two packages per row on phones whatever the image size', () => {
        expect(columnsWhen({ isPhone: true })).toBe('repeat(2, minmax(0, 1fr))');
    });

    it('follows the image size on wider windows', () => {
        expect(columnsWhen({ isPhone: false })).toBe('repeat(auto-fill, minmax(300px, 1fr))');
    });
});

describe('CardGrid empty state (#57 — inline clear-filters escape hatch)', () => {
    it('shows a "Clear all filters" button when a filter narrowed the list to zero', () => {
        const onClearFilters = vi.fn();
        render(
            <CardGrid
                packages={[]}
                totalCount={430}
                onContextMenu={noop}
                onSelect={noop}
                onRate={noop}
                onToggleFavorite={noop}
                onOpenActionSheet={noop}
                viewMode="grid"
                isFiltered
                onClearFilters={onClearFilters}
            />
        );

        const button = screen.getByRole('button', { name: /clear all filters/i });
        fireEvent.click(button);
        expect(onClearFilters).toHaveBeenCalledTimes(1);
    });

    it('does not show the clear-filters button when no filter is active (library is genuinely empty)', () => {
        render(
            <CardGrid
                packages={[]}
                totalCount={0}
                onContextMenu={noop}
                onSelect={noop}
                onRate={noop}
                onToggleFavorite={noop}
                onOpenActionSheet={noop}
                viewMode="grid"
                isFiltered={false}
            />
        );
        expect(screen.queryByRole('button', { name: /clear all filters/i })).not.toBeInTheDocument();
    });

    it('does not show the clear-filters button when not filtered, even if results are briefly empty', () => {
        render(
            <CardGrid
                packages={[]}
                totalCount={430}
                onContextMenu={noop}
                onSelect={noop}
                onRate={noop}
                onToggleFavorite={noop}
                onOpenActionSheet={noop}
                viewMode="grid"
                isFiltered={false}
            />
        );
        expect(screen.queryByRole('button', { name: /clear all filters/i })).not.toBeInTheDocument();
    });
});
