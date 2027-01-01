import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, Download } from "lucide-react";

interface UpgradeModalProps {
    open: boolean;
    version: string;
    onUpdate: () => void;
    onCancel: () => void;
    downloading: boolean;
}

export function UpgradeModal({ open, version, onUpdate, onCancel, downloading }: UpgradeModalProps) {
    return (
        <AnimatePresence>
            {open && (
                <div className="fixed inset-0 z-[70] flex items-center justify-center bg-shade/70 backdrop-blur-sm">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        className="bg-surface border border-line rounded-xl shadow-2xl p-6 w-full max-w-md"
                    >
                        {!downloading ? (
                            <>
                                <div className="flex items-center gap-3 mb-4">
                                    <div className="p-3 bg-accent/20 text-accent-text rounded-full">
                                        <AlertCircle size={32} />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-bold text-content">Update Available</h2>
                                        <p className="text-soft text-sm">A new version ({version}) is ready.</p>
                                    </div>
                                </div>
                                <p className="text-soft mb-6">
                                    Would you like to download and install the update now? The application will restart automatically.
                                </p>
                                <div className="flex justify-end gap-3">
                                    <button
                                        onClick={onCancel}
                                        className="px-4 py-2 rounded-lg bg-raised hover:bg-float text-soft transition-colors"
                                    >
                                        Skip
                                    </button>
                                    <button
                                        onClick={onUpdate}
                                        className="px-4 py-2 rounded-lg bg-gloss shadow-gloss hover:brightness-110 text-accent-ink font-medium transition-colors flex items-center gap-2"
                                    >
                                        <Download size={18} />
                                        Update Now
                                    </button>
                                </div>
                            </>
                        ) : (
                            <div className="flex flex-col items-center py-6">
                                <div className="relative w-16 h-16 mb-4">
                                    <div className="absolute inset-0 border-4 border-line rounded-full"></div>
                                    <div className="absolute inset-0 border-4 border-t-accent border-r-transparent border-b-transparent border-l-transparent rounded-full animate-spin"></div>
                                </div>
                                <h3 className="text-xl font-bold text-content mb-2">Downloading Update...</h3>
                                <p className="text-soft text-sm">Please wait, this might take a moment.</p>
                            </div>
                        )}
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
}
