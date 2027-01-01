import { X, AlertCircle } from 'lucide-react';

interface MissingDepsModalProps {
    isOpen: boolean;
    onClose: () => void;
    pkgName: string;
    missingDeps: string[];
}

const MissingDepsModal = ({ isOpen, onClose, pkgName, missingDeps }: MissingDepsModalProps) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-shade/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-surface rounded-3xl shadow-floating max-w-lg w-full flex flex-col max-h-[80vh]">
                <div className="p-4 flex justify-between items-center">
                    <h2 className="text-lg font-bold text-content flex items-center gap-2">
                        <AlertCircle className="text-danger" size={20} />
                        Missing Dependencies
                    </h2>
                    <button onClick={onClose} className="text-soft hover:text-content transition-colors">
                        <X size={20} />
                    </button>
                </div>

                <div className="p-4 overflow-y-auto flex-1 custom-scrollbar">
                    <p className="text-soft mb-4 text-sm">
                        The package <span className="font-semibold text-content">{pkgName}</span> requires the following packages which are missing from your library:
                    </p>
                    <div className="space-y-2">
                        {missingDeps.map((dep, idx) => (
                            <div key={idx} className="bg-content/5 p-2 rounded font-mono text-sm text-danger flex items-center gap-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-danger"></span>
                                {dep}
                            </div>
                        ))}
                    </div>
                </div>

                <div className="p-4 flex justify-end">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 bg-content/10 hover:bg-content/15 text-content rounded-xl font-display transition-colors"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
};

export default MissingDepsModal;
