import { createContext, FC, ReactNode, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { useToasts } from '../../context/ToastContext';
import { ActionMode } from '../../services/actions';
import { CleanupReason, VarPackage } from '../../types';
import { countOf } from '../../utils/countOf';
import { addContent, Content, contentId, countContent, readPocket, removeContent, savePocket } from './pocketContent';

const TOAST_ID = 'pocket';

export interface ActionOptions {
    includesDependencies?: boolean;
    /** Why Cleanup suggested deleting these paths. */
    cleanup?: Record<string, CleanupReason>;
}

/** What the action window was opened for. */
export interface OpenAction extends ActionOptions {
    /** Packages put aside earlier are never pulled into a new action, so it does not always work on the pocket. */
    isPocket: boolean;
    content: Content;
    /** Null asks what to do first. */
    mode: ActionMode | null;
}

interface PocketContextType {
    pocket: Content;
    pocketCount: number;
    isInPocket: (pkg: Pick<VarPackage, 'filePath'>) => boolean;
    addToPocket: (packages: VarPackage[]) => void;
    addKeysToPocket: (content: Content) => void;
    /** Takes packages out and offers to undo it. */
    dropFromPocket: (content: Content) => void;
    /** Takes out what was dealt with, without a word. */
    clearFromPocket: (content: Content) => void;
    openAction: OpenAction | null;
    openPocket: (mode?: ActionMode) => void;
    /** Opens the window for a bulk action on these packages. Nothing happens before it is confirmed there. */
    act: (mode: ActionMode, packages: VarPackage[], options?: ActionOptions) => void;
    actOn: (mode: ActionMode, content: Content, options?: ActionOptions) => void;
    closeAction: () => void;
}

const PocketContext = createContext<PocketContextType | undefined>(undefined);

const pathsOf = (packages: VarPackage[]) => packages.map(({ filePath }) => filePath);

/** Packages put aside on this device, and the window every bulk action goes through. */
export const PocketProvider: FC<{ children: ReactNode }> = ({ children }) => {
    const { showToast, removeToast } = useToasts();
    const [pocket, setPocket] = useState(readPocket);
    const [openAction, setOpenAction] = useState<OpenAction | null>(null);
    const latest = useRef(pocket);

    const change = useCallback((next: Content) => {
        latest.current = next;
        savePocket(next);
        setPocket(next);
    }, []);

    const openPocket = useCallback((mode?: ActionMode) => {
        removeToast(TOAST_ID);
        setOpenAction({ isPocket: true, content: latest.current, mode: mode ?? null });
    }, [removeToast]);

    const actOn = useCallback((mode: ActionMode, content: Content, options: ActionOptions = {}) => {
        if (content.length === 0) return;
        removeToast(TOAST_ID);
        const isPocket = content.length === latest.current.length && removeContent(content, latest.current).length === 0;
        setOpenAction({ ...options, isPocket, content, mode });
    }, [removeToast]);

    const addKeysToPocket = useCallback((content: Content) => {
        const next = addContent(latest.current, content);
        const added = countContent(content);
        change(next);
        showToast({ id: TOAST_ID, type: 'success', message: `${countOf(added, 'package')} added to the pocket`, actions: [{ label: 'Review', run: () => openPocket() }] });
    }, [change, openPocket, showToast]);

    const dropFromPocket = useCallback((content: Content) => {
        const before = latest.current;
        const next = removeContent(before, content);
        if (next.length === before.length) return;
        change(next);
        showToast({
            id: TOAST_ID, type: 'info', message: `${countOf(before.length - next.length, 'package')} taken out of the pocket`,
            actions: [{ label: 'Undo', run: () => change(addContent(latest.current, removeContent(before, next))) }],
        });
    }, [change, showToast]);

    const ids = useMemo(() => new Set(pocket.map(contentId)), [pocket]);

    const value = useMemo<PocketContextType>(() => ({
        pocket,
        pocketCount: countContent(pocket),
        isInPocket: pkg => ids.has(contentId(pkg.filePath)),
        addToPocket: packages => addKeysToPocket(pathsOf(packages)),
        addKeysToPocket,
        dropFromPocket,
        clearFromPocket: content => change(removeContent(latest.current, content)),
        openAction, openPocket,
        act: (mode, packages, options) => actOn(mode, pathsOf(packages), options),
        actOn,
        closeAction: () => setOpenAction(null),
    }), [pocket, ids, addKeysToPocket, dropFromPocket, change, openAction, openPocket, actOn]);
    return <PocketContext.Provider value={value}>{children}</PocketContext.Provider>;
};

export const usePocket = () => {
    const context = useContext(PocketContext);
    if (!context) throw new Error('usePocket must be used within PocketProvider');
    return context;
};
