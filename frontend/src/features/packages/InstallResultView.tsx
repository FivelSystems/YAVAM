import React from 'react';
import { CheckCircle, AlertTriangle } from 'lucide-react';

interface InstallResultViewProps {
    installed: number;
    skipped: number;
    errors: string[];
    skippedDetails: string[]; // List of names skipped
    total: number; // Total attempted
    onViewLibrary: () => void;
    onClose: () => void;
}

export const InstallResultView: React.FC<InstallResultViewProps> = ({
    installed,
    skipped,
    errors,
    skippedDetails,
    total,
    onViewLibrary,
    onClose
}) => {
    return (
        <div className="flex flex-col h-full">
            <div className="flex-1 flex flex-col items-center space-y-6 text-center overflow-y-auto custom-scrollbar pr-2 p-6">
                {/* Result Summary Icon */}
                <div className="w-16 h-16 bg-accent/20 text-accent-text rounded-full flex items-center justify-center mb-2">
                    <CheckCircle size={32} />
                </div>
                <div>
                    <h3 className="text-xl font-bold text-content">Installation Complete</h3>
                    <p className="text-soft mt-1">
                        Processed {total} packages
                    </p>
                </div>

                {/* Stats Grid */}
                <div className="grid grid-cols-3 gap-3 w-full">
                    <div className="bg-go/10 border border-go/20 rounded-lg p-3">
                        <div className="text-2xl font-bold text-go">{installed}</div>
                        <div className="text-xs text-go/70 uppercase tracking-wider font-medium">Installed</div>
                    </div>
                    <div className="bg-warning/10 border border-warning/20 rounded-lg p-3">
                        <div className="text-2xl font-bold text-warning">{skipped}</div>
                        <div className="text-xs text-warning/70 uppercase tracking-wider font-medium">Skipped</div>
                    </div>
                    <div className="bg-danger/10 border border-danger/20 rounded-lg p-3">
                        <div className="text-2xl font-bold text-danger">{errors.length}</div>
                        <div className="text-xs text-danger/70 uppercase tracking-wider font-medium">Errors</div>
                    </div>
                </div>

                {/* Details List (conditionally rendered) */}
                {(skippedDetails.length > 0 || errors.length > 0) && (
                    <div className="w-full text-left space-y-2 mt-4">
                        <p className="text-sm font-medium text-soft">Details:</p>
                        <div className="max-h-40 overflow-y-auto bg-canvas/50 rounded-lg p-3 border border-line text-sm space-y-1">
                            {errors.map((name, i) => (
                                <div key={`err-${i}`} className="flex items-center gap-2 text-danger">
                                    <AlertTriangle size={12} />
                                    <span className="truncate">{name} (Error)</span>
                                </div>
                            ))}
                            {skippedDetails.map((name, i) => (
                                <div key={`skip-${i}`} className="flex items-center gap-2 text-warning">
                                    <AlertTriangle size={12} />
                                    <span className="truncate">{name} (Skipped - Exists)</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* Footer Actions */}
            <div className="p-4 border-t border-line bg-canvas/50 flex gap-3 mt-auto">
                <button
                    onClick={onViewLibrary}
                    className="flex-1 py-2.5 bg-raised hover:bg-float text-content rounded-lg font-medium transition-colors border border-line-strong"
                >
                    View Library
                </button>
                <button
                    onClick={onClose}
                    className="flex-1 py-2.5 bg-gloss shadow-gloss hover:brightness-110 text-accent-ink rounded-lg font-medium transition-colors shadow-accent/10"
                >
                    Ok
                </button>
            </div>
        </div>
    );
};
