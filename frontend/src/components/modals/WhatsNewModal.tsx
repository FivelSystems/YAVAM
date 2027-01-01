import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Sparkles } from 'lucide-react';
import Markdown from 'react-markdown';

interface WhatsNewModalProps {
    isOpen: boolean;
    onClose: () => void;
    content: string;
    version: string;
}

export const WhatsNewModal: React.FC<WhatsNewModalProps> = ({ isOpen, onClose, content, version }) => {
    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-shade/70 backdrop-blur-sm z-[60]"
                        onClick={onClose}
                    />

                    {/* Modal */}
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 20 }}
                        className="fixed inset-0 flex items-center justify-center z-[60] pointer-events-none p-4"
                    >
                        <div className="bg-canvas border border-line/50 rounded-xl shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col pointer-events-auto overflow-hidden">
                            {/* Header */}
                            <div className="flex items-center justify-between p-6 border-b border-line bg-canvas/50 relative overflow-hidden">
                                {/* Decor */}
                                <div className="absolute top-0 left-0 w-full h-1 bg-accent/50" />

                                <div className="flex items-center gap-3">
                                    <div className="p-2 bg-accent/10 rounded-lg">
                                        <Sparkles className="text-accent-text" size={20} />
                                    </div>
                                    <div>
                                        <h2 className="text-lg font-bold text-content">What's New in v{version}</h2>
                                    </div>
                                </div>
                                <button
                                    onClick={onClose}
                                    className="p-2 hover:bg-raised rounded-lg text-soft hover:text-content transition-colors"
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            {/* Content */}
                            <div className="p-6 overflow-y-auto custom-scrollbar">
                                <div className="prose prose-invert prose-blue max-w-none prose-p:text-soft prose-headings:text-content prose-li:text-soft prose-strong:text-accent-text prose-a:text-accent-text">
                                    <Markdown>{content.replace(/<!--[\s\S]*?-->/g, '')}</Markdown>
                                </div>
                            </div>

                            {/* Footer */}
                            <div className="p-6 border-t border-line bg-canvas/50 flex justify-end">
                                <button
                                    onClick={onClose}
                                    className="px-6 py-2.5 bg-raised hover:bg-float text-content rounded-lg font-medium transition-all active:scale-95"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
};
