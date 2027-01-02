import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LostOnline, PlannedPackage } from '../../services/actions';
import { idOf, TakenDown, TakenDownGap } from '../../services/takenDown';
import { VarPackage } from '../../types';
import { buildMatcher, parseSearchQuery } from '../../utils/search';
import { LastCopies } from '../pocket/components/LastCopies';
import { CardSticker } from './components/card/CardSticker';
import { TakenDownMark } from './components/card/TakenDownMark';
import { unansweredIn } from './searchGap';
import { TakenDownGapPage } from './TakenDownGapPage';
import { describeTakenDown } from './takenDownWords';

const context = vi.hoisted(() => ({ takenDownGap: '' as string, askTakenDownAgain: vi.fn() }));
const switchOnline = vi.hoisted(() => vi.fn());
vi.mock('../../context/PackageContext', () => ({ usePackageContext: () => context }));
vi.mock('../discover/DiscoverContext', () => ({ useDiscover: () => ({ switchOnline }) }));
vi.mock('../../services/host', () => ({ isHost: () => true, hostApp: () => ({ TryHubAgain: async () => undefined }) }));
vi.mock('../pocket/components/PlanPicture', () => ({ PlanPicture: () => null }));

const LAST_SEEN = new Date(2026, 10, 5, 12).getTime() / 1000;
const gone: TakenDown = { source: 'VaM Hub', lastSeen: LAST_SEEN, older: '' };
const pkg = (extra: Partial<VarPackage> = {}) => ({ filePath: 'x', fileName: 'A.Skin.3.var', size: 1, isEnabled: true, missingDeps: [], meta: { creator: 'A', packageName: 'Skin', version: '3' }, takenDown: gone, ...extra }) as VarPackage;
const NO_PRIVACY = { censorThumbnails: false, blurAmount: 0, hidePackageNames: false, hideCreatorNames: false };

describe('packages that were taken down', () => {
    beforeEach(() => { vi.clearAllMocks(); context.takenDownGap = ''; });

    it('are named in both states of the file', () => {
        expect(['A.Skin.3.var', 'A.Skin.3.VAR.disabled'].map(fileName => idOf(pkg({ fileName })))).toEqual(['a.skin.3', 'a.skin.3']);
    });

    it('never show a date that nobody knows', () => {
        expect(describeTakenDown(gone)).toBe('The VaM Hub no longer has it. YAVAM last saw it there on November 5, 2026.');
        expect(describeTakenDown({ source: 'packages.example', lastSeen: 0, older: '2' })).toBe('Packages.example no longer has this version. It was already gone when YAVAM first looked there. Only the older v2 is still online.');
    });

    it('can be searched for, also by the old name, unless they are corrupt', () => {
        const all = [pkg(), pkg({ takenDown: undefined }), pkg({ isCorrupt: true })];
        for (const query of ['status:taken-down', 'status:archived']) expect(all.filter(buildMatcher(parseSearchQuery(query)))).toEqual([all[0]]);
    });

    it('have their own label, and only a mark where another label is', () => {
        const show = (shown: VarPackage) => render(<><CardSticker pkg={shown} /><TakenDownMark pkg={shown} /></>).container.textContent;
        expect(show(pkg())).toBe('Taken down');
        expect(screen.queryByRole('img', { name: 'Taken down' })).toBeNull();
        expect(show(pkg({ isEnabled: false }))).toBe('Disabled');
        expect(screen.getByRole('img', { name: 'Taken down' }).title).toContain('November 5, 2026');
        expect(show(pkg({ missingDeps: ['B.C.1'] }))).toBe('1 missing');
        expect(screen.getAllByRole('img', { name: 'Taken down' })).toHaveLength(2);
        expect(show(pkg({ isCorrupt: true }))).toBe('Corrupt');
        expect(screen.getAllByRole('img', { name: 'Taken down' })).toHaveLength(2);
    });

    it.each<[TakenDownGap, string, string | null]>([
        ['off', 'turned off', 'Look online'], ['checking', 'Checking the VaM Hub', null], ['unreachable', 'not answering', 'Try again'], ['unknown', 'on this device', null],
    ])('are not guessed: %s', async (gap, reason, button) => {
        context.takenDownGap = gap;
        expect(unansweredIn('status:taken-down', { usageGap: '', takenDownGap: gap })).toBe('taken-down');
        expect(unansweredIn('status:enabled', { usageGap: '', takenDownGap: gap })).toBeNull();
        render(<TakenDownGapPage onClear={vi.fn()} />);
        expect(screen.getByRole('status')).toHaveTextContent(reason);
        expect(screen.getAllByRole('button')).toHaveLength(button ? 2 : 1);
        if (!button) return;
        fireEvent.click(screen.getByRole('button', { name: button }));
        if (gap === 'off') expect(switchOnline).toHaveBeenCalledWith(true);
        else await waitFor(() => expect(context.askTakenDownAgain).toHaveBeenCalledOnce());
    });

    const losing = (count: number, older = '') => Array.from({ length: count }, (_, i) => ({
        pkg: { filePath: `${i}`, packageName: `Skin${i}`, creator: 'Maker', version: '3' } as PlannedPackage,
        lost: { ...gone, older, key: `${i}`, staysIn: [], isNewerThere: false } as LostOnline,
    }));

    it('are shown by name before the last copy goes', () => {
        render(<LastCopies packages={losing(5)} isPartial={false} doubt="" privacy={NO_PRIVACY} />);
        expect(screen.getByRole('alert')).toHaveTextContent('Your last copies of 5 packages that were taken down');
        expect(screen.getAllByRole('listitem')).toHaveLength(3);
        expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Skin0Maker · v3 · VaM Hub · last seen November 5, 2026');
        fireEvent.click(screen.getByRole('button', { name: 'Show all 5' }));
        expect(screen.getAllByRole('listitem')).toHaveLength(5);
    });

    it('are not called the last ones while a library is unread', () => {
        render(<LastCopies packages={losing(1)} isPartial={false} doubt=" Archive is not fully read yet." privacy={NO_PRIVACY} />);
        expect(screen.getByRole('alert')).toHaveTextContent('Maybe your last copy of a package that was taken down');
        expect(screen.getByRole('alert')).toHaveTextContent('Archive is not fully read yet.');
    });

    it('tell a device nothing about libraries it cannot open, and keep hidden names hidden', () => {
        const { container } = render(<LastCopies packages={losing(1, '2')} isPartial doubt="" privacy={{ ...NO_PRIVACY, hidePackageNames: true, hideCreatorNames: true }} />);
        expect(screen.getByRole('alert')).toHaveTextContent('no library you can open has another copy');
        expect(screen.getByRole('alert')).toHaveTextContent('You may not be able to get this version again.');
        expect(container.innerHTML).not.toMatch(/Skin0|Maker/);
    });
});
