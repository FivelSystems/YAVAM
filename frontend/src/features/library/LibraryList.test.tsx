import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { LibraryList } from './LibraryList';
import { stubMemoryLocalStorage } from '../../test/memoryStorage';

const LIBRARIES = ['/library/one', 'C:\\library\\two'];
const PACKAGES: never[] = [];
const selectLibrary = vi.fn();
const removeLibrary = vi.fn();
const browseAndAdd = vi.fn();

vi.mock('../../context/PackageContext', () => ({ usePackageContext: () => ({ packages: PACKAGES }) }));
vi.mock('../../context/LibraryContext', () => ({
    useLibraryContext: () => ({
        libraries: LIBRARIES, activeLibIndex: 0,
        selectLibrary, removeLibrary, browseAndAdd, reorderLibraries: vi.fn(),
    }),
}));

describe('LibraryList', () => {
    let store: Map<string, string>;
    const fetchMock = vi.fn();
    const onDone = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
        store = stubMemoryLocalStorage();
        fetchMock.mockResolvedValue({ ok: true, json: async () => ({ [LIBRARIES[0]]: 1234 }) });
        vi.stubGlobal('fetch', fetchMock);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        // @ts-ignore
        delete window.go;
    });

    it('sends the stored session token with the counts request on the web', async () => {
        store.set('yavam_auth_token', 'stored-token');

        render(<LibraryList onDone={onDone} />);

        expect(await screen.findByText((1234).toLocaleString())).toBeTruthy();
        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe('/api/library/counts');
        expect(init.headers.Authorization).toBe('Bearer stored-token');
    });

    it('switches library and closes', () => {
        render(<LibraryList onDone={onDone} />);
        fireEvent.click(screen.getByText('two'));
        expect(selectLibrary).toHaveBeenCalledWith(1);
        expect(onDone).toHaveBeenCalled();
    });

    it('removes a library without switching to it', () => {
        render(<LibraryList onDone={onDone} />);
        fireEvent.click(screen.getByLabelText('Remove two'));
        expect(removeLibrary).toHaveBeenCalledWith(LIBRARIES[1]);
        expect(selectLibrary).not.toHaveBeenCalled();
    });

    it('offers to add a library only on the host', async () => {
        const { unmount } = render(<LibraryList onDone={onDone} />);
        expect(screen.queryByText('Add Library')).toBeNull();
        unmount();

        // @ts-ignore
        window.go = { main: { App: { GetLibraryCounts: vi.fn().mockResolvedValue({ [LIBRARIES[0]]: 7 }) } } };
        render(<LibraryList onDone={onDone} />);
        expect(await screen.findByText('7')).toBeTruthy();
        fireEvent.click(screen.getByText('Add Library'));
        expect(browseAndAdd).toHaveBeenCalled();
    });
});
