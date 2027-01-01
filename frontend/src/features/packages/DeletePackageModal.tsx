import { useState, useEffect, useMemo } from 'react';
import { Trash2, AlertTriangle, HardDrive, X, ChevronDown, Check, ShieldAlert } from 'lucide-react';
import clsx from 'clsx';
import { usePackageContext } from '../../context/PackageContext';
import { formatBytes } from '../../utils/format';
import { VarPackage } from '../../types';


const getBasename = (path: string) => path.split(/[/\\]/).pop() || path;

interface DeletePackageModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (files: string[]) => Promise<void>;
    packagesToDelete: string[];
}

type DeleteMode = 'keep' | 'purge_unused' | 'purge_all';

export const DeletePackageModal = ({ isOpen, onClose, onConfirm, packagesToDelete }: DeletePackageModalProps) => {
    const { packages } = usePackageContext();
    const [mode, setMode] = useState<DeleteMode>('keep');
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [analyzing, setAnalyzing] = useState(false);

    // Impact Results
    const [impactMap, setImpactMap] = useState({
        safe: [] as string[],
        unsafe: [] as string[]
    });

    // `packages` keeps mutating live while a background scan runs. Snapshotting it only on the
    // open transition keeps the impact analysis (and the list it renders) stable for as long as
    // the modal stays open, instead of re-running on every scan flush.
    const [snapshot, setSnapshot] = useState<{ packages: VarPackage[]; packagesToDelete: string[] } | null>(null);

    useEffect(() => {
        if (isOpen) {
            setSnapshot({ packages, packagesToDelete });
        } else {
            setMode('keep'); // Reset on close
        }
        // Intentionally only re-runs on the isOpen transition: including `packages`/`packagesToDelete`
        // here would re-snapshot on every background scan tick, reintroducing the flicker this fixes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    // Run Analysis whenever the snapshot refreshes (i.e. each time the modal opens)
    useEffect(() => {
        if (!snapshot) return;

        setAnalyzing(true);
        // Defer to prevent UI blocking
        setTimeout(() => {
            import('../../utils/packageDependencyAnalysis').then(({ analyzeGraph, getImpact, getAllDependencies }) => {
                const { reverseDeps } = analyzeGraph(snapshot.packages);

                // 1. Safe Purge Impact
                const safeImpact = getImpact(snapshot.packagesToDelete, snapshot.packages, reverseDeps);

                // 2. Force Purge Impact ("Unsafe" / All Deps)
                const allDeps = getAllDependencies(snapshot.packagesToDelete, snapshot.packages);

                setImpactMap({
                    safe: safeImpact.cascade,
                    unsafe: allDeps
                });
                setAnalyzing(false);
            });
        }, 50);
    }, [snapshot]);

    const snapshotTargets = snapshot?.packagesToDelete ?? packagesToDelete;
    const snapshotPackages = snapshot?.packages ?? packages;

    // Derived List based on Mode
    const filesToDelete = useMemo(() => {
        let extras: string[] = [];
        if (mode === 'purge_unused') extras = impactMap.safe;
        if (mode === 'purge_all') extras = impactMap.unsafe;

        // Combine unique
        return Array.from(new Set([...snapshotTargets, ...extras]));
    }, [mode, snapshotTargets, impactMap]);

    // Calculate Total Size
    const totalSize = useMemo(() => {
        let size = 0;
        const fileSet = new Set(filesToDelete);
        snapshotPackages.forEach(p => {
            if (fileSet.has(p.filePath)) size += p.size;
        });
        return size;
    }, [filesToDelete, snapshotPackages]);


    if (!isOpen) return null;

    const options = [
        {
            id: 'keep',
            label: 'Keep dependencies',
            tag: 'Default',
            desc: "Only deletes the package, it doesn't touch any dependencies."
        },
        {
            id: 'purge_unused',
            label: 'Purge unused dependencies',
            tag: 'Recommended',
            tagColor: 'green',
            desc: "Deletes the package and removes all dependencies that no other package depends on."
        },
        {
            id: 'purge_all',
            label: 'Purge all dependencies',
            tag: 'May break other packages',
            tagColor: 'red',
            desc: "Deletes all dependencies and the package itself, unconditionally."
        }
    ];

    const currentOption = options.find(o => o.id === mode) || options[0];

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-shade/70 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-canvas rounded-xl border border-line w-full max-w-2xl flex flex-col shadow-2xl relative overflow-hidden">

                {/* Header */}
                <div className="p-5 border-b border-line flex items-start justify-between bg-canvas/50">
                    <div className="flex gap-4">
                        <div className={clsx("p-3 rounded-xl flex items-center justify-center", mode === 'purge_all' ? "bg-danger/20 text-danger" : "bg-surface text-soft")}>
                            {mode === 'purge_all' ? <ShieldAlert size={28} /> : <Trash2 size={28} />}
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-content">Delete Packages</h2>
                            <div className="text-sm text-soft mt-1">
                                {snapshotTargets.length} package{snapshotTargets.length !== 1 ? 's' : ''} selected
                            </div>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 text-muted hover:text-content rounded-lg hover:bg-surface transition-colors">
                        <X size={20} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 flex flex-col gap-6">

                    {/* Mode Selector (Dropdown) */}
                    <div className="relative z-20">
                        <label className="text-xs font-semibold text-muted uppercase tracking-wider mb-2 block">Deletion Mode</label>
                        <button
                            onClick={() => setIsMenuOpen(!isMenuOpen)}
                            className="w-full flex items-center justify-between p-4 bg-surface border border-line rounded-lg hover:border-line-strong transition-all text-left group"
                        >
                            <div>
                                <div className="font-bold text-content flex items-center gap-2">
                                    {currentOption.label}
                                    {currentOption.tag && (
                                        <span className={clsx(
                                            "text-[10px] px-2 py-0.5 rounded-full uppercase font-bold tracking-wide",
                                            currentOption.tagColor === 'green' ? "bg-go/20 text-go" :
                                                currentOption.tagColor === 'red' ? "bg-danger/20 text-danger" :
                                                    "bg-raised text-soft"
                                        )}>
                                            {currentOption.tag}
                                        </span>
                                    )}
                                </div>
                                <div className="text-sm text-soft mt-1 group-hover:text-soft">
                                    {currentOption.desc}
                                </div>
                            </div>
                            <ChevronDown className={clsx("text-muted transition-transform", isMenuOpen && "rotate-180")} />
                        </button>

                        {/* Dropdown Menu */}
                        {isMenuOpen && (
                            <div className="absolute top-full left-0 right-0 mt-2 bg-surface border border-line rounded-xl shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-2">
                                {options.map(opt => (
                                    <button
                                        key={opt.id}
                                        onClick={() => { setMode(opt.id as DeleteMode); setIsMenuOpen(false); }}
                                        className="w-full text-left p-4 hover:bg-raised border-b border-line/50 last:border-0 flex items-start gap-3 transition-colors"
                                    >
                                        <div className={clsx("mt-1 w-4 h-4 rounded-full border flex items-center justify-center", mode === opt.id ? "border-accent bg-accent" : "border-line-strong")}>
                                            {mode === opt.id && <Check size={10} className="text-accent-ink" />}
                                        </div>
                                        <div>
                                            <div className="font-bold text-content text-sm flex items-center gap-2">
                                                {opt.label}
                                                {opt.tag && opt.tagColor === 'red' && <span className="text-[9px] bg-danger/20 text-danger px-1.5 rounded ml-1">UNSAFE</span>}
                                            </div>
                                            <div className="text-xs text-soft mt-0.5 max-w-[90%]">{opt.desc}</div>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Stats & List */}
                    <div className="bg-canvas/30 rounded-xl border border-line/50 flex flex-col h-48">
                        <div className="p-3 border-b border-line flex items-center justify-between text-xs text-soft bg-canvas/30">
                            <span>Packages to delete ({filesToDelete.length})</span>
                            <div className="flex items-center gap-2 text-soft">
                                <HardDrive size={14} className="text-accent-text" />
                                <span className="font-mono">{formatBytes(totalSize)}</span> to Recycle Bin
                            </div>
                        </div>
                        <div className="flex-1 overflow-y-auto p-2 space-y-1">
                            {analyzing ? (
                                <div className="h-full flex items-center justify-center text-muted gap-2 text-sm">
                                    <div className="w-4 h-4 border-2 border-accent border-t-transparent rounded-full animate-spin"></div>
                                    Analyzing dependencies...
                                </div>
                            ) : (
                                filesToDelete.map(path => {
                                    const isTarget = snapshotTargets.includes(path);
                                    return (
                                        <div key={path} className="flex items-center gap-2 px-3 py-1.5 rounded hover:bg-surface/50 text-xs group">
                                            <span className={clsx("font-mono font-bold w-12 text-right shrink-0", isTarget ? "text-danger" : "text-accent-text")}>
                                                {isTarget ? '[DEL]' : '[DEP]'}
                                            </span>
                                            <span className="text-soft truncate" title={path}>{getBasename(path)}</span>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>

                    {/* Warning for Force Purge */}
                    {mode === 'purge_all' && (
                        <div className="flex items-start gap-3 p-3 bg-danger/10 border border-danger/20 rounded-lg">
                            <AlertTriangle className="text-danger shrink-0 mt-0.5" size={16} />
                            <p className="text-xs text-danger">
                                <b>Warning:</b> You are about to delete packages that may be used by other scenes or presets. This will likely break content in your library.
                            </p>
                        </div>
                    )}

                </div>

                {/* Footer */}
                <div className="p-5 border-t border-line bg-canvas flex justify-end gap-3">
                    <button
                        onClick={onClose}
                        className="px-5 py-2.5 rounded-lg text-sm font-medium text-soft hover:text-content hover:bg-surface transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={() => onConfirm(filesToDelete)}
                        disabled={analyzing}
                        className={clsx(
                            "px-6 py-2.5 rounded-lg text-sm font-bold shadow-lg transition-all flex items-center gap-2",
                            mode === 'purge_all'
                                ? "bg-danger hover:bg-danger/85 text-status-ink shadow-danger/10"
                                : "bg-gloss shadow-gloss hover:brightness-110 text-accent-ink shadow-accent/10"
                        )}
                    >
                        {mode === 'purge_all' ? 'Force Delete' : 'Delete'}
                    </button>
                </div>
            </div>
        </div>
    );
};
