import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { X, Sparkles, Layers, AlertTriangle } from 'lucide-react';
import clsx from 'clsx';
import { VarPackage } from '../../types';
import { formatBytes } from '../../utils/format';

interface OptimizationModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (merge: boolean, resolutionStrategy: 'latest' | 'manual' | 'none' | 'delete-older', manualPlan: ManualPlan) => void;
    mergePlan: { keep: VarPackage, delete: VarPackage[] }[];
    resolveGroups: { id: string, packages: VarPackage[] }[];
    targetPackage?: VarPackage;
}

export type ManualPlan = Record<string, string>; // PackageID -> SelectedFilePath (or "none")

export const OptimizationModal = ({ isOpen, onClose, onConfirm, mergePlan, resolveGroups, targetPackage }: OptimizationModalProps) => {


    const [enableMerge, setEnableMerge] = useState(true);
    const [resolutionStrategy, setResolutionStrategy] = useState<'latest' | 'manual' | 'none' | 'delete-older'>('latest');
    const [manualSelections, setManualSelections] = useState<ManualPlan>({});
    const [activeTab, setActiveTab] = useState<'merge' | 'versions' | 'review' | null>(null);

    // Derived Stats
    const mergeCount = mergePlan.reduce((acc, g) => acc + g.delete.length, 0);
    const resolveCount = resolveGroups.length;

    // Calculate Potential Savings (Merge)
    const potentialMergeSavings = mergePlan.reduce((acc, g) => {
        return acc + g.delete.reduce((sum, d) => sum + (d.size || 0), 0);
    }, 0);

    // Calculate Savings from Versions (Approximate for 'delete-older')
    const potentialVersionSavings = resolveGroups.reduce((acc, group) => {
        if (resolutionStrategy === 'delete-older' || resolutionStrategy === 'latest') {
            // Logic: All but latest are "removed" (deleted or disabled)
            // For disk space, only 'delete-older' counts.
            if (resolutionStrategy !== 'delete-older') return acc;

            const sorted = [...group.packages].sort((a, b) => (parseInt(b.meta.version) || 0) - (parseInt(a.meta.version) || 0));
            // Keep sorted[0], delete rest
            return acc + sorted.slice(1).reduce((sum, p) => sum + (p.size || 0), 0);
        }
        return acc;
    }, 0);

    const totalExpectedSavings = (enableMerge ? potentialMergeSavings : 0) + potentialVersionSavings;

    // Initialize/Reset
    useEffect(() => {
        if (isOpen) {
            const initial: ManualPlan = {};
            resolveGroups.forEach(g => {
                const sorted = [...g.packages].sort((a, b) => (parseInt(b.meta.version) || 0) - (parseInt(a.meta.version) || 0));
                if (sorted.length > 0) initial[g.id] = sorted[0].filePath;
            });
            setManualSelections(initial);
            setEnableMerge(mergeCount > 0); // Default to true only if duplicates exist
            setResolutionStrategy('latest');

            // Set Initial Tab
            if (mergeCount > 0) setActiveTab('merge');
            else if (resolveCount > 0) setActiveTab('versions');
            else setActiveTab('review');
        }
    }, [isOpen, resolveGroups, mergeCount, resolveCount]);

    if (!isOpen) return null;

    const contextLabel = targetPackage ? "Single Package" : `Library Scope (${mergePlan.length + resolveGroups.length} Issues)`;

    // Render Preview for Latest/Delete
    const renderVersionPreview = () => {
        if (resolveGroups.length === 0) return <p className="text-muted italic text-sm">No version conflicts found.</p>;

        return (
            <div className="bg-canvas/50 rounded-lg border border-line max-h-40 overflow-y-auto custom-scrollbar p-2">
                <p className="text-xs font-bold text-muted uppercase px-2 mb-1 sticky top-0 bg-canvas/90 backdrop-blur">
                    {resolutionStrategy === 'delete-older' ? "Versions to be sent to the Recycle Bin:" : "Versions to be DISABLED:"}
                </p>
                {resolveGroups.map((group, idx) => {
                    const sorted = [...group.packages].sort((a, b) => (parseInt(b.meta.version) || 0) - (parseInt(a.meta.version) || 0));
                    const kept = sorted[0]; // Latest
                    const others = sorted.slice(1);
                    if (others.length === 0) return null;

                    return (
                        <div key={idx} className="text-xs text-soft px-2 py-1 border-b border-line/50 last:border-0 truncate">
                            <span className="text-content">{group.packages[0].meta.packageName}</span>
                            <span className="text-muted ml-1">keeping v{kept.meta.version},</span>
                            <span className={clsx("ml-1 font-bold", resolutionStrategy === 'delete-older' ? "text-danger" : "text-warning")}>
                                {resolutionStrategy === 'delete-older' ? "sending to Recycle Bin" : "disabling"} {others.map(p => `v${p.meta.version}`).join(', ')}
                            </span>
                        </div>
                    );
                })}
            </div>
        );
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-shade/70 backdrop-blur-sm p-4">
            <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-surface border border-line rounded-xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[90vh] overflow-hidden"
            >
                {/* Context Banner */}
                <div className="bg-accent/15 border-b border-line p-3 px-6 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-medium text-accent-text">
                        <Sparkles size={16} />
                        <span className="uppercase tracking-wide text-xs opacity-70">Optimization Context:</span>
                        <span className="text-content">{contextLabel}</span>
                    </div>
                    <button onClick={onClose} className="text-soft hover:text-content transition-colors">
                        <X size={20} />
                    </button>
                </div>

                <div className="p-6 border-b border-line bg-surface">
                    <h2 className="text-2xl font-bold text-content mb-1">
                        {targetPackage ? `Fix ${targetPackage.meta.packageName}` : "Optimize Library"}
                    </h2>
                    <p className="text-soft text-sm">Review and apply fixes to your library.</p>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar bg-canvas/30">

                    {/* Tab 1: Merging */}
                    <div className={clsx("border rounded-xl transition-all overflow-hidden", activeTab === 'merge' ? "border-accent/50 bg-surface" : "border-line bg-surface/50")}>
                        <div className="p-4 flex items-center justify-between cursor-pointer hover:bg-raised/50 transition-colors" onClick={() => setActiveTab(activeTab === 'merge' ? null : 'merge')}>
                            <div className="flex items-center gap-3">
                                <div className={clsx("p-2 rounded-lg", activeTab === 'merge' ? "bg-accent/20 text-accent-text" : "bg-raised text-soft")}><Layers size={20} /></div>
                                <div><h3 className="text-base font-bold text-content">Merge Duplicates</h3><p className="text-xs text-soft">Consolidate exact copies</p></div>
                            </div>
                            <div className="flex items-center gap-3">
                                {mergeCount > 0 ? (
                                    <div onClick={(e) => e.stopPropagation()}>
                                        <label className="relative inline-flex items-center cursor-pointer">
                                            <input type="checkbox" className="sr-only peer" checked={enableMerge} onChange={(e) => setEnableMerge(e.target.checked)} />
                                            <div className="w-9 h-5 bg-raised peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-accent rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-content after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-content after:border-line-strong after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-accent"></div>
                                        </label>
                                    </div>
                                ) : <span className="text-xs text-muted italic">No duplicates</span>}
                            </div>
                        </div>
                        {activeTab === 'merge' && (
                            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="border-t border-line p-4 bg-canvas/50">
                                {mergeCount > 0 ? (
                                    <div className="flex flex-col gap-4">
                                        <div className="flex items-center gap-4">
                                            <div className="bg-go/10 p-3 rounded-full"><Sparkles size={24} className="text-go" /></div>
                                            <div>
                                                <p className="text-content font-medium">Space to be saved: <span className="text-go font-bold">{formatBytes(potentialMergeSavings)}</span></p>
                                                <p className="text-sm text-soft">{mergeCount} duplicate files defined in {mergePlan.length} groups will be moved to the Recycle Bin. One copy of each will be preserved in the root.</p>
                                            </div>
                                        </div>
                                        <div className="bg-surface rounded-lg border border-line max-h-40 overflow-y-auto custom-scrollbar p-2">
                                            <p className="text-xs font-bold text-muted uppercase px-2 mb-1 sticky top-0 bg-surface">Packages affected:</p>
                                            {mergePlan.map((group, idx) => (
                                                <div key={idx} className="text-xs text-soft px-2 py-1 border-b border-line/50 last:border-0 truncate">
                                                    {group.keep.meta.packageName} <span className="text-muted">v{group.keep.meta.version} ({group.delete.length} duplicates)</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ) : (<p className="text-muted italic text-center text-sm">No exact duplicates found.</p>)}
                            </motion.div>
                        )}
                    </div>

                    {/* Tab 2: Versions */}
                    <div className={clsx("border rounded-xl transition-all overflow-hidden", activeTab === 'versions' ? "border-duplicate/50 bg-surface" : "border-line bg-surface/50")}>
                        <div className="p-4 flex items-center justify-between cursor-pointer hover:bg-raised/50 transition-colors" onClick={() => setActiveTab(activeTab === 'versions' ? null : 'versions')}>
                            <div className="flex items-center gap-3">
                                <div className={clsx("p-2 rounded-lg", activeTab === 'versions' ? "bg-duplicate/20 text-duplicate" : "bg-raised text-soft")}><Layers size={20} /></div>
                                <div><h3 className="text-base font-bold text-content">Versions</h3><p className="text-xs text-soft">Resolve package conflicts</p></div>
                            </div>
                            <div className="flex items-center gap-3">
                                {resolveCount > 0 && <span className="bg-raised text-soft text-xs px-2 py-1 rounded-full">{resolveCount} Conflicts</span>}
                            </div>
                        </div>
                        {activeTab === 'versions' && (
                            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="border-t border-line p-4 bg-canvas/50">
                                <div className="mb-4">
                                    <label className="block text-xs font-bold text-soft uppercase mb-2">Resolution Strategy</label>
                                    <select value={resolutionStrategy} onChange={(e) => setResolutionStrategy(e.target.value as any)} className="w-full bg-surface border border-line-strong text-content text-sm rounded-lg focus:ring-duplicate focus:border-duplicate block p-2.5 outline-none">
                                        <option value="latest">Keep Latest (Disable Others)</option>
                                        <option value="delete-older" className="text-danger font-bold">Keep Latest (Send Others to Recycle Bin)</option>
                                        <option value="manual">Manual Selection</option>
                                        <option value="none">Do Nothing</option>
                                    </select>
                                </div>
                                <div className="bg-duplicate/10 border border-duplicate/20 rounded-lg p-3 mb-4">
                                    <div className="flex gap-2 text-sm text-soft">
                                        <AlertTriangle size={16} className="text-duplicate shrink-0 mt-0.5" />
                                        <div>
                                            {resolutionStrategy === 'latest' && "Older versions will be DISABLED. Only the latest version will remain active."}
                                            {resolutionStrategy === 'delete-older' && <span className="text-danger">Older versions will be sent to the Recycle Bin. You can still restore them from there if this was a mistake, unless the library sits on a network/removable volume with no Recycle Bin.</span>}
                                            {resolutionStrategy === 'manual' && "Manually select which version to keep. Non-selected versions will be disabled."}
                                            {resolutionStrategy === 'none' && "No changes will be made."}
                                        </div>
                                    </div>
                                </div>

                                {/* Previews */}
                                {(resolutionStrategy === 'latest' || resolutionStrategy === 'delete-older') && renderVersionPreview()}

                                {resolutionStrategy === 'manual' && resolveCount > 0 && (
                                    <div className="divide-y divide-line max-h-60 overflow-y-auto custom-scrollbar border border-line rounded-lg bg-surface">
                                        {resolveGroups.map(group => {
                                            const sorted = [...group.packages].sort((a, b) => (parseInt(b.meta.version) || 0) - (parseInt(a.meta.version) || 0));
                                            const selection = manualSelections[group.id] || "none";
                                            return (
                                                <div key={group.id} className="p-3 flex items-center justify-between gap-4">
                                                    <div className="min-w-0 flex-1">
                                                        <div className="text-sm font-medium text-content truncate">{group.packages[0].meta.packageName}</div>
                                                        <div className="text-xs text-muted truncate">{group.packages[0].meta.creator}</div>
                                                    </div>
                                                    <select value={selection} onChange={(e) => setManualSelections(prev => ({ ...prev, [group.id]: e.target.value }))} className="bg-raised border border-line-strong text-xs text-content rounded px-2 py-1 outline-none w-40">
                                                        <option value="none">Ignore</option>
                                                        {sorted.map(p => (<option key={p.filePath} value={p.filePath}>v{p.meta.version} {p === sorted[0] ? "(Latest)" : ""}</option>))}
                                                    </select>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </motion.div>
                        )}
                    </div>

                    {/* Tab 3: Review (New) */}
                    <div className={clsx("border rounded-xl transition-all overflow-hidden", activeTab === 'review' ? "border-go/50 bg-surface" : "border-line bg-surface/50")}>
                        <div className="p-4 flex items-center justify-between cursor-pointer hover:bg-raised/50 transition-colors" onClick={() => setActiveTab(activeTab === 'review' ? null : 'review')}>
                            <div className="flex items-center gap-3">
                                <div className={clsx("p-2 rounded-lg", activeTab === 'review' ? "bg-go/20 text-go" : "bg-raised text-soft")}><Sparkles size={20} /></div>
                                <div><h3 className="text-base font-bold text-content">Review & Optimize</h3><p className="text-xs text-soft">Confirm and execute</p></div>
                            </div>
                            <div className="text-right">
                                <span className="block text-go font-bold text-sm">Save {formatBytes(totalExpectedSavings)}</span>
                            </div>
                        </div>
                        {activeTab === 'review' && (
                            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="border-t border-line p-4 bg-canvas/50">
                                <div className="space-y-4">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="bg-surface p-3 rounded-lg border border-line text-center">
                                            <div className="text-2xl font-bold text-content">{enableMerge ? mergeCount : 0}</div>
                                            <div className="text-xs text-soft uppercase">Files to Merge</div>
                                        </div>
                                        <div className="bg-surface p-3 rounded-lg border border-line text-center">
                                            <div className="text-2xl font-bold text-content">{resolutionStrategy !== 'none' ? resolveCount : 0}</div>
                                            <div className="text-xs text-soft uppercase">Conflicts Resolved</div>
                                        </div>
                                    </div>

                                    <div className="text-sm text-soft space-y-2">
                                        <p>You are about to:</p>
                                        <ul className="list-disc pl-5 space-y-1">
                                            <li>{enableMerge ? `Merge ${mergeCount} exact duplicate files, sending them to the Recycle Bin.` : "Skip merging exact duplicates."}</li>
                                            <li>
                                                {resolutionStrategy === 'latest' && "Disable older versions, keeping only the latest."}
                                                {resolutionStrategy === 'delete-older' && <span className="text-danger font-bold">Send older versions to the Recycle Bin, keeping only the latest.</span>}
                                                {resolutionStrategy === 'manual' && "Apply manual version selections."}
                                                {resolutionStrategy === 'none' && "Skip version conflict resolution."}
                                            </li>
                                        </ul>
                                    </div>

                                    <button onClick={() => onConfirm(enableMerge, resolutionStrategy, manualSelections)} className="w-full py-4 mt-2 rounded-lg bg-gloss hover:brightness-110 text-accent-ink font-bold shadow-gloss flex items-center justify-center gap-2 transform transition-transform active:scale-95">
                                        <Sparkles size={20} />
                                        Confirm Optimization ({formatBytes(totalExpectedSavings)})
                                    </button>
                                </div>
                            </motion.div>
                        )}
                    </div>
                </div>

                <div className="p-6 border-t border-line bg-surface flex justify-between gap-3 shrink-0 rounded-b-xl">
                    <button onClick={onClose} className="px-4 py-2 rounded-lg bg-raised hover:bg-float text-content font-medium">Cancel</button>
                    {activeTab !== 'review' && (
                        <button onClick={() => setActiveTab('review')} className="px-6 py-2 rounded-lg bg-gloss shadow-gloss hover:brightness-110 text-accent-ink font-bold">
                            Review Changes
                        </button>
                    )}
                </div>
            </motion.div>
        </div>
    );
};
