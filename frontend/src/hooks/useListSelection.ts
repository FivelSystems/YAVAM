import { Dispatch, SetStateAction, useCallback } from 'react';

interface ListSelectionOptions {
    /** What the list shows, in order. */
    ids: string[];
    /** The item whose details are shown. Ranges start there. */
    openId: string | null;
    setOpenId: (id: string | null) => void;
    selectedIds: ReadonlySet<string>;
    setSelectedIds: Dispatch<SetStateAction<Set<string>>>;
}

type Modifiers = Pick<MouseEvent, 'ctrlKey' | 'metaKey' | 'shiftKey'>;

/** How items of a list are opened and picked with the mouse and the keyboard, the same in the library and online. */
export const useListSelection = ({ ids, openId, setOpenId, selectedIds, setSelectedIds }: ListSelectionOptions) => {
    /** Items are being picked, as opposed to one being open. An open item is always selected too. */
    const isSelecting = selectedIds.size > 1 || (selectedIds.size === 1 && !(openId !== null && selectedIds.has(openId)));

    const openOnly = useCallback((id: string | null) => {
        setOpenId(id);
        setSelectedIds(new Set(id === null ? [] : [id]));
    }, [setOpenId, setSelectedIds]);

    const flip = useCallback((id: string) => setSelectedIds(previous => {
        const next = new Set(previous);
        if (!next.delete(id)) next.add(id);
        return next;
    }), [setSelectedIds]);

    const add = useCallback((added: string[]) => setSelectedIds(previous => new Set([...previous, ...added])), [setSelectedIds]);

    /** Opens an item, or with `adds` also keeps what is selected. */
    const moveTo = useCallback((id: string, adds: boolean) => {
        if (!adds) return openOnly(id);
        setOpenId(id);
        add([id]);
    }, [openOnly, setOpenId, add]);

    /** Ctrl picks one more, Shift everything in between, and a second click closes it. */
    const click = useCallback((id: string, modifiers?: Modifiers) => {
        if (modifiers?.ctrlKey || modifiers?.metaKey) {
            flip(id);
            setOpenId(id);
            return;
        }
        if (modifiers?.shiftKey && openId !== null) {
            const start = ids.indexOf(openId), end = ids.indexOf(id);
            if (start !== -1 && end !== -1) add(ids.slice(Math.min(start, end), Math.max(start, end) + 1));
            setOpenId(id);
            return;
        }
        openOnly(openId === id && selectedIds.size === 1 ? null : id);
    }, [ids, openId, selectedIds, setOpenId, openOnly, flip, add]);

    const toggle = useCallback((id: string) => {
        if (!isSelecting && selectedIds.has(id)) setOpenId(null);
        else flip(id);
    }, [isSelecting, selectedIds, setOpenId, flip]);

    /** Moves from the open item to its neighbour. Returns its index, or null when there is none. */
    const step = useCallback((direction: -1 | 1, adds: boolean): number | null => {
        const current = openId === null ? -1 : ids.indexOf(openId);
        const next = current + direction;
        if (current === -1 || next < 0 || next >= ids.length) return null;
        moveTo(ids[next], adds);
        return next;
    }, [ids, openId, moveTo]);

    return { isSelecting, openOnly, moveTo, click, toggle, step };
};
