import { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, waitFor, fireEvent } from '@testing-library/react';
import { UploadModal } from './UploadModal';
import { ToastProvider } from '../../context/ToastContext';
import { ToastContainer } from '../layout/ToastContainer';
import { stubMemoryLocalStorage } from '../../test/memoryStorage';

const LIBRARY = '/library/main';
const PLENTY_OF_SPACE = { free: 1_000_000_000, total: 2_000_000_000 };
const noop = () => { };
const nameOf = (path: string) => path;

function jsonResponse(status: number, body: unknown) {
    return { ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) };
}

const onClose = vi.fn();

/** Holds the dropped files the way the dashboard does. */
const Harness = ({ files, libraries }: { files: File[]; libraries: string[] }) => {
    const [dropped, setDropped] = useState(files);
    return (
        <ToastProvider>
            <input aria-label="drop" type="file" onChange={event => setDropped([...(event.target.files ?? [])])} />
            <UploadModal
                isOpen
                onClose={onClose}
                initialFiles={dropped}
                onAppendFiles={() => setDropped([])}
                libraries={libraries}
                initialLibrary={LIBRARY}
                canAddTo={() => true}
                nameOf={nameOf}
                onSuccess={noop}
            />
            <ToastContainer />
        </ToastProvider>
    );
};

const renderModal = (files: File[], libraries = [LIBRARY]) => render(<Harness files={files} libraries={libraries} />);
const drop = (...files: File[]) => fireEvent.change(screen.getByLabelText('drop'), { target: { files } });

async function startUpload(fileCount: number) {
    const installButton = await screen.findByRole('button', { name: `Add ${fileCount} ${fileCount === 1 ? 'file' : 'files'}` });
    await waitFor(() => expect(installButton).toBeEnabled());
    fireEvent.click(installButton);
}

describe('UploadModal rejection feedback (web mode)', () => {
    let uploadResponses: ReturnType<typeof jsonResponse>[];
    const fetchMock = vi.fn();

    beforeEach(() => {
        stubMemoryLocalStorage();
        uploadResponses = [];
        fetchMock.mockReset();
        onClose.mockReset();
        fetchMock.mockImplementation(async (url: string) => {
            if (url.startsWith('/api/disk-space')) return jsonResponse(200, PLENTY_OF_SPACE);
            if (url === '/api/scan/collisions') return jsonResponse(200, { collisions: [] });
            if (url === '/api/upload') return uploadResponses.shift();
            throw new Error(`unexpected request ${url}`);
        });
        vi.stubGlobal('fetch', fetchMock);
        vi.spyOn(console, 'error').mockImplementation(() => { });
        vi.spyOn(console, 'log').mockImplementation(() => { });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('tells the user a duplicate already exists in the library', async () => {
        uploadResponses.push(jsonResponse(409, { success: false, message: 'Package already exists in library: dup.var' }));
        renderModal([new File(['x'], 'dup.var')]);

        await startUpload(1);

        expect(await screen.findAllByText('dup.var already exists in the library.')).not.toHaveLength(0);
        expect(screen.getByRole('heading', { name: 'Nothing was added' })).toBeInTheDocument();
    });

    it('shows the server reason when the file name is refused', async () => {
        uploadResponses.push(jsonResponse(400, { success: false, message: 'Package file name contains characters or names that are not allowed' }));
        renderModal([new File(['x'], 'odd.var')]);

        await startUpload(1);

        expect(await screen.findAllByText('odd.var was not uploaded: Package file name contains characters or names that are not allowed')).not.toHaveLength(0);
    });

    it('says nothing was uploaded when every file in the batch is refused', async () => {
        uploadResponses.push(
            jsonResponse(409, { success: false, message: 'exists' }),
            jsonResponse(409, { success: false, message: 'exists' }),
        );
        renderModal([new File(['a'], 'one.var'), new File(['bb'], 'two.var')]);

        await startUpload(2);

        expect(await screen.findByText('None of the files were uploaded.')).toBeInTheDocument();
        expect(fetchMock.mock.calls.filter(([url]) => url === '/api/upload')).toHaveLength(2);
    });

    it('says how many files were added', async () => {
        uploadResponses.push(jsonResponse(200, { success: true }));
        renderModal([new File(['x'], 'fine.var')]);

        await startUpload(1);

        expect(await screen.findByText('1 file is now in the library.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
    });

    it('falls back to the server message for other refusals', async () => {
        uploadResponses.push(jsonResponse(413, { success: false, message: 'Upload exceeds the maximum request size' }));
        renderModal([new File(['x'], 'big.var')]);

        await startUpload(1);

        expect(await screen.findAllByText('big.var could not be uploaded: Upload exceeds the maximum request size')).not.toHaveLength(0);
    });

    it('keeps the files when a click lands beside the window or a library changes', async () => {
        const files = [new File(['x'], 'kept.var')];
        const { rerender } = renderModal(files);
        expect(await screen.findByText('kept.var')).toBeInTheDocument();
        fireEvent.keyDown(window, { key: 'Escape' });
        fireEvent.click(screen.getByRole('dialog').previousElementSibling!);
        expect(onClose).not.toHaveBeenCalled();
        rerender(<Harness files={files} libraries={[LIBRARY, '/library/new']} />);
        expect(screen.getByText('kept.var')).toBeInTheDocument();
    });

    it('offers files dropped during the adding afterwards', async () => {
        let answer = (_response: unknown) => { };
        uploadResponses.push(new Promise(resolve => { answer = resolve; }) as never);
        renderModal([new File(['x'], 'first.var')]);
        await startUpload(1);
        await screen.findByRole('progressbar');
        drop(new File(['y'], 'second.var'));
        answer(jsonResponse(200, { success: true }));

        fireEvent.click(await screen.findByRole('button', { name: 'Continue with the new files' }));
        expect(await screen.findByText('second.var')).toBeInTheDocument();
        expect(screen.queryByText('first.var')).toBeNull();
        expect(onClose).not.toHaveBeenCalled();
    });

    it('ignores a late answer about a library that is no longer chosen', async () => {
        const other = '/library/other';
        let answerFirst = (_response: unknown) => { };
        fetchMock.mockImplementation(async (url: string, options?: RequestInit) => {
            if (url.startsWith('/api/disk-space')) return jsonResponse(200, PLENTY_OF_SPACE);
            if (JSON.parse(String(options?.body)).path === LIBRARY) return new Promise(resolve => { answerFirst = resolve; });
            return jsonResponse(200, { collisions: [] });
        });
        renderModal([new File(['x'], 'same.var')], [LIBRARY, other]);
        await screen.findByText('same.var');
        fireEvent.click(screen.getByRole('checkbox', { name: other }), { detail: 1 });
        await waitFor(() => expect(screen.getByRole('button', { name: 'Add 1 file' })).toBeEnabled());
        await act(async () => answerFirst(jsonResponse(200, { collisions: ['same.var'] })));
        expect(screen.getByText('New')).toBeInTheDocument();
    });

    it('adds a file to every chosen library that does not have it', async () => {
        const other = '/library/other';
        fetchMock.mockImplementation(async (url: string, options?: RequestInit) => {
            if (url.startsWith('/api/disk-space')) return jsonResponse(200, PLENTY_OF_SPACE);
            if (url === '/api/upload') return jsonResponse(200, { success: true });
            return jsonResponse(200, { collisions: JSON.parse(String(options?.body)).path === other ? ['old.var'] : [] });
        });
        renderModal([new File(['x'], 'new.var'), new File(['yy'], 'old.var')], [LIBRARY, other]);
        fireEvent.click(await screen.findByRole('checkbox', { name: other }), { detail: 1, ctrlKey: true });
        expect(await screen.findByText('New in 1 of 2')).toBeInTheDocument();
        await startUpload(3);
        expect(await screen.findByText('3 files added across 2 libraries.')).toBeInTheDocument();
        expect(screen.getByText(`old.var (${other})`)).toBeInTheDocument();
        const sent = fetchMock.mock.calls.filter(([url]) => url === '/api/upload').map(([, { body }]) => body.get('path') + body.get('file').name);
        expect(sent).toEqual([`${LIBRARY}new.var`, `${LIBRARY}old.var`, `${other}new.var`]);
    });
});
