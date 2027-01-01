import { Github } from 'lucide-react';
import { motion } from 'framer-motion';

const container = {
    hidden: { opacity: 0 },
    show: {
        opacity: 1,
        transition: {
            staggerChildren: 0.1
        }
    }
};

const item = {
    hidden: { opacity: 0, scale: 0.95 },
    show: { opacity: 1, scale: 1 }
};

interface AboutTabProps {
    appVersion: string;
}

const AboutTab = ({ appVersion }: AboutTabProps) => {
    return (
        <motion.div
            className="space-y-8 h-full flex flex-col justify-center"
            variants={container}
            initial="hidden"
            animate="show"
        >
            <div className="flex flex-col items-center justify-center h-full">
                <motion.div
                    variants={item}
                    className="bg-surface/50 border border-line/50 rounded-2xl p-6 md:p-8 flex flex-col md:flex-row items-center gap-6 md:gap-8 shadow-2xl max-w-xl w-full"
                >
                    <div className="w-24 h-24 md:w-32 md:h-32 bg-gloss shadow-gloss rounded-2xl flex items-center justify-center shrink-0 overflow-hidden">
                        <img src="/favicon.png" alt="YAVAM Logo" className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 text-center md:text-left space-y-4 w-full">
                        <div>
                            <h2 className="text-3xl md:text-4xl font-bold text-content tracking-tight">YAVAM</h2>
                            <p className="text-soft text-sm mt-1">Yet Another VaM Addon Manager</p>
                        </div>
                        <div className="flex flex-col md:flex-row items-center gap-3 pt-2 justify-center md:justify-start">
                            <span className="px-2.5 py-1 bg-raised/50 rounded-md text-xs font-mono text-soft border border-line-strong/50">
                                {appVersion}
                            </span>
                            <div className="hidden md:block h-4 w-px bg-raised"></div>
                            <button
                                onClick={() => {
                                    // @ts-ignore
                                    if (window.runtime) window.runtime.BrowserOpenURL("https://github.com/fivelsystems/yavam");
                                    else window.open("https://github.com/fivelsystems/yavam", "_blank");
                                }}
                                className="flex items-center gap-2 text-soft hover:text-content transition-colors text-xs font-medium uppercase tracking-wide group"
                            >
                                <Github size={14} className="group-hover:text-accent-text transition-colors" />
                                <span>Repository</span>
                            </button>
                        </div>
                    </div>
                </motion.div>
                <motion.div variants={item} className="mt-8 md:mt-12 text-center space-y-1">
                    <p className="text-muted text-sm">Designed & Developed by <span className="text-soft font-medium">FivelSystems</span></p>
                    <p className="text-[10px] text-muted uppercase tracking-widest">Copyright © 2026</p>
                </motion.div>
            </div>
        </motion.div>
    );
};

export default AboutTab;
