import { motion } from 'framer-motion';
import { CheckCircle, AlertCircle, HardDrive, Loader2 } from 'lucide-react';
import clsx from 'clsx';
import { formatBytes } from '../../utils/format';

interface OptimizationProgressModalProps {
    isOpen: boolean;
    onClose: () => void;
    current: number;
    total: number;
    currentFile: string;
    spaceSaved: number; // in bytes
    completed: boolean;
    errors: string[];
}

export const OptimizationProgressModal = ({
    isOpen,
    onClose,
    current,
    total,
    currentFile,
    spaceSaved,
    completed,
    errors
}: OptimizationProgressModalProps) => {
    if (!isOpen) return null;



    return (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-shade/70 backdrop-blur-sm">
            <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="bg-surface border border-line rounded-xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col"
            >
                <div className="p-6 flex flex-col items-center text-center">
                    {completed ? (
                        <>
                            <div className={clsx("w-16 h-16 rounded-full flex items-center justify-center mb-4", errors.length > 0 ? "bg-warning/10" : "bg-go/10")}>
                                {errors.length > 0
                                    ? <AlertCircle size={32} className="text-warning" />
                                    : <CheckCircle size={32} className="text-go" />}
                            </div>
                            <h2 className="text-2xl font-bold text-content mb-2">
                                {errors.length > 0 ? "Completed with Errors" : "Optimization Complete"}
                            </h2>
                            <p className="text-soft mb-6">
                                {errors.length > 0
                                    ? "Some files could not be processed — check the error log below before assuming nothing was skipped."
                                    : "Files were sent to the Recycle Bin and version conflicts were resolved as requested."}
                            </p>
                        </>
                    ) : (
                        <>
                            <div className="w-16 h-16 bg-accent/10 rounded-full flex items-center justify-center mb-4">
                                <Loader2 size={32} className="text-accent-text animate-spin" />
                            </div>
                            <h2 className="text-xl font-bold text-content mb-2">Optimizing Library...</h2>
                            <p className="text-soft text-sm mb-6 max-w-[80%] truncate" title={currentFile}>
                                {currentFile || "Preparing..."}
                            </p>
                        </>
                    )}

                    {/* Progress Bar (Only when running) */}
                    {!completed && (
                        <div className="w-full mb-2">
                            <div className="h-2 w-full bg-raised rounded-full overflow-hidden">
                                <motion.div
                                    className="h-full bg-accent"
                                    initial={{ width: 0 }}
                                    animate={{ width: `${total > 0 ? (current / total) * 100 : 0}%` }}
                                />
                            </div>
                            <div className="flex justify-between text-xs text-soft mt-2">
                                <span>{current} processed</span>
                                <span>{total} total</span>
                            </div>
                        </div>
                    )}

                    {/* Stats Result (Only when completed) */}
                    {completed && (
                        <div className="grid grid-cols-2 gap-4 w-full mb-6">
                            <div className="bg-raised/50 rounded-lg p-4 flex flex-col items-center">
                                <HardDrive size={24} className="text-accent-text mb-2" />
                                <span className="text-2xl font-bold text-content">{formatBytes(spaceSaved)}</span>
                                <span className="text-xs text-soft uppercase tracking-wider">Sent to Recycle Bin</span>
                            </div>
                            <div className="bg-raised/50 rounded-lg p-4 flex flex-col items-center">
                                <AlertCircle size={24} className={errors.length > 0 ? "text-danger mb-2" : "text-muted mb-2"} />
                                <span className={clsx("text-2xl font-bold", errors.length > 0 ? "text-danger" : "text-content")}>
                                    {errors.length}
                                </span>
                                <span className="text-xs text-soft uppercase tracking-wider">Errors</span>
                            </div>
                        </div>
                    )}

                    {/* Error Log */}
                    {errors.length > 0 && completed && (
                        <div className="w-full bg-danger/5 border border-danger/20 rounded-lg p-3 text-left mb-6 max-h-32 overflow-y-auto">
                            <p className="text-xs font-bold text-danger mb-2">Error Log:</p>
                            {errors.map((e, i) => (
                                <div key={i} className="text-xs text-danger font-mono truncate">{e}</div>
                            ))}
                        </div>
                    )}

                    {completed && (
                        <button
                            onClick={onClose}
                            className="w-full py-3 bg-gloss shadow-gloss hover:brightness-110 text-accent-ink rounded-lg font-medium transition-colors"
                        >
                            Okay, Close
                        </button>
                    )}
                </div>
            </motion.div>
        </div>
    );
};
