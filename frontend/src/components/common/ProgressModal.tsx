import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2 } from 'lucide-react';

interface ProgressModalProps {
    isOpen: boolean;
    current: number;
    total: number;
    message?: string;
}

export const ProgressModal: React.FC<ProgressModalProps> = ({ isOpen, current, total, message = "Scanning Library..." }) => {
    return (
        <AnimatePresence>
            {isOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-shade/70 backdrop-blur-sm">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className="bg-canvas border border-line rounded-lg p-6 shadow-xl w-80 flex flex-col items-center"
                    >
                        <Loader2 className="w-10 h-10 text-accent-text animate-spin mb-4" />
                        <h3 className="text-lg font-semibold text-content mb-2">{message}</h3>
                        <div className="w-full bg-surface rounded-full h-2.5 mb-2 overflow-hidden">
                            <motion.div
                                className="bg-accent h-2.5 rounded-full"
                                initial={{ width: 0 }}
                                animate={{ width: `${(current / Math.max(total, 1)) * 100}%` }}
                                transition={{ duration: 0.2 }}
                            />
                        </div>
                        <p className="text-sm text-soft font-mono">
                            {current} / {total}
                        </p>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
};
