import { X, AlertTriangle, CheckCircle } from 'lucide-react';
import { VarPackage } from '../../types';

interface VersionResolutionModalProps {
    isOpen: boolean;
    onClose: () => void;
    duplicates: VarPackage[];
    onResolve: (keepPkg: VarPackage) => void;
    onMerge: (duplicates: VarPackage[]) => void;
}

const VersionResolutionModal = ({ isOpen, onClose, duplicates, onResolve, onMerge }: VersionResolutionModalProps) => {
    if (!isOpen) return null;

    // 1. Check for Exact Duplicates (Same Version + Size + Hash if avail)
    // Group by unique key
    const exactGroups: Record<string, VarPackage[]> = {};
    duplicates.forEach(p => {
        const key = `${p.meta.version}-${p.size}`;
        if (!exactGroups[key]) exactGroups[key] = [];
        exactGroups[key].push(p);
    });

    const hasExactDuplicates = Object.values(exactGroups).some(g => g.length > 1);

    // Sort duplicates by version (descending)
    const sorted = [...duplicates].sort((a, b) => {
        // Parse versions as integers for VAM standard (1, 2, ..., 15)
        const vA = parseInt(a.meta.version);
        const vB = parseInt(b.meta.version);

        if (!isNaN(vA) && !isNaN(vB)) {
            return vB - vA; // Descending (15 before 3)
        }

        // Fallback for non-numeric versions
        return b.fileName.localeCompare(a.fileName, undefined, { numeric: true, sensitivity: 'base' });
    });

    // Heuristic for Latest Version (Keep)
    // Attempt to identify the "Best" candidate (highest version)
    // Here we just pick the top of sorted list?
    // User asked for "Only Latest" button.

    const handleOnlyLatest = () => {
        // Assume sorted[0] is latest?
        // Need robust sort.
        // Let's rely on simple string sort for now or better heuristic later.
        if (sorted.length > 0) {
            onResolve(sorted[0]);
        }
    };

    if (hasExactDuplicates) {
        return (
            <div className="fixed inset-0 bg-shade/70 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
                <div className="bg-surface border border-duplicate/50 rounded-xl shadow-2xl max-w-md w-full flex flex-col p-6 text-center">
                    <div className="mx-auto bg-duplicate/20 p-4 rounded-full mb-4">
                        <CheckCircle size={48} className="text-duplicate" />
                    </div>
                    <h2 className="text-xl font-bold text-content mb-2">Duplicate Copies Detected</h2>
                    <p className="text-soft mb-6 text-sm">
                        Before resolving version conflicts, we found <strong>exact duplicate files</strong>.
                        We recommend merging them first to clean up your library. This will keep one copy in the root and delete the rest.
                    </p>

                    <button
                        onClick={() => onMerge(duplicates)}
                        className="w-full bg-duplicate hover:bg-duplicate/85 text-accent-ink font-bold py-3 px-4 rounded-lg transition-all transform hover:scale-[1.02] mb-3"
                    >
                        Merge Duplicates First
                    </button>

                    <button onClick={onClose} className="text-muted text-sm hover:text-soft underline">
                        Cancel
                    </button>
                </div>
            </div>
        );
    }


    return (
        <div className="fixed inset-0 bg-shade/70 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
            <div className="bg-surface border border-line rounded-xl shadow-2xl max-w-2xl w-full flex flex-col max-h-[80vh]">
                <div className="p-4 border-b border-line flex justify-between items-center bg-warning/10">
                    <h2 className="text-lg font-bold text-warning flex items-center gap-2">
                        <AlertTriangle size={20} />
                        Resolve Multiple Versions
                    </h2>
                    <button onClick={onClose} className="text-soft hover:text-content transition-colors">
                        <X size={20} />
                    </button>
                </div>

                <div className="p-4 overflow-y-auto flex-1 custom-scrollbar">
                    <div className="flex justify-between items-end mb-4">
                        <p className="text-soft text-sm">
                            Select the version to <strong>Keep Active</strong> (others will be disabled):
                        </p>
                        <button
                            onClick={handleOnlyLatest}
                            className="bg-accent/20 hover:bg-accent/30 text-accent-text text-xs px-3 py-1.5 rounded border border-accent/30 transition-colors uppercase font-bold tracking-wider"
                        >
                            Keep Latest Only
                        </button>
                    </div>

                    <div className="space-y-3">
                        {sorted.map((pkg) => {
                            const isIdenticalToOthers = sorted.some(p => p.filePath !== pkg.filePath && p.size === pkg.size && p.meta.version === pkg.meta.version);

                            return (
                                <div
                                    key={pkg.filePath}
                                    onClick={() => onResolve(pkg)}
                                    className="bg-canvas/50 p-3 rounded-lg border border-line hover:border-accent hover:bg-surface/80 transition-all cursor-pointer flex justify-between items-center group active:scale-[0.98]"
                                >
                                    <div className="min-w-0 pr-4">
                                        <div className="font-bold text-content truncate text-base flex items-center gap-2">
                                            {pkg.meta.packageName || pkg.fileName}
                                            {isIdenticalToOthers && (
                                                <span className="text-[10px] bg-duplicate/20 text-duplicate px-1.5 py-0.5 rounded border border-duplicate/30">
                                                    Duplicate
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-xs text-soft mt-0.5 flex items-center gap-2">
                                            <span className="bg-surface px-1.5 py-0.5 rounded text-soft border border-line">
                                                v{pkg.meta.version || '?'}
                                            </span>
                                            <span className="truncate">{pkg.meta.creator}</span>
                                            <span className="text-muted">•</span>
                                            <span className="font-mono text-muted">{(pkg.size / 1024 / 1024).toFixed(2)} MB</span>
                                        </div>
                                        <div className="text-[10px] text-muted mt-1 truncate font-mono hidden sm:block">
                                            {pkg.filePath}
                                        </div>
                                    </div>
                                    <div className="shrink-0 text-muted group-hover:text-accent-text transition-colors">
                                        <CheckCircle size={24} />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                <div className="p-4 border-t border-line flex justify-end">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 text-soft hover:text-content transition-colors text-sm"
                    >
                        Cancel
                    </button>
                </div>
            </div>
        </div>
    );
};

export default VersionResolutionModal;
