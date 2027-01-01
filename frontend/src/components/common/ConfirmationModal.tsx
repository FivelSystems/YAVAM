import { AlertTriangle, Trash2, LucideIcon } from 'lucide-react';
import { Button } from '../ui/Button';
import { createPortal } from 'react-dom';

interface ConfirmationModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title: string;
    message: string;
    confirmText?: string;
    confirmStyle?: 'danger' | 'primary' | 'warning' | 'purple';
    icon?: LucideIcon;
}

const ConfirmationModal = ({ isOpen, onClose, onConfirm, title, message, confirmText = "Confirm", confirmStyle = 'primary', icon: Icon }: ConfirmationModalProps) => {
    if (!isOpen) return null;

    // Default icons if none provided
    const DefaultIcon = Icon || AlertTriangle;

    return createPortal(
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-shade/70 backdrop-blur-sm">
            <div className="bg-surface rounded-3xl shadow-floating p-7 w-full max-w-md mx-4 animate-pop">
                <div className="flex items-center gap-3 mb-4 text-content">
                    {confirmStyle === 'danger' && (
                        <div className="bg-danger/20 p-2.5 rounded-full">
                            <DefaultIcon size={24} className="text-danger" />
                        </div>
                    )}
                    {confirmStyle === 'warning' && (
                        <div className="bg-warning/20 p-2.5 rounded-full">
                            <DefaultIcon size={24} className="text-warning" />
                        </div>
                    )}
                    {confirmStyle === 'primary' && (
                        <div className="bg-accent/20 p-2.5 rounded-full">
                            <DefaultIcon size={24} className="text-accent-text" />
                        </div>
                    )}
                    {confirmStyle === 'purple' && (
                        <div className="bg-duplicate/20 p-2.5 rounded-full">
                            <DefaultIcon size={24} className="text-duplicate" />
                        </div>
                    )}
                    <h2 className="text-2xl font-semibold">{title}</h2>
                </div>

                <p className="text-soft mb-6 leading-relaxed whitespace-pre-wrap">
                    {message}
                </p>

                <div className="flex justify-end gap-3">
                    <Button variant="secondary" onClick={onClose}>Cancel</Button>
                    <Button variant={confirmStyle === 'danger' ? 'dangerFill' : 'primary'} icon={confirmStyle === 'danger' && <Trash2 size={18} />} onClick={onConfirm}>{confirmText}</Button>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default ConfirmationModal;
