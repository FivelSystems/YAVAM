import Markdown from 'react-markdown';
import { Sparkles } from 'lucide-react';
import { Button } from '../ui/Button';
import Modal from '../ui/Modal';

interface WhatsNewModalProps {
    isOpen: boolean;
    onClose: () => void;
    content: string;
    version: string;
}

const HTML_COMMENTS = /<!--[\s\S]*?-->/g;

export const WhatsNewModal = ({ isOpen, onClose, content, version }: WhatsNewModalProps) => (
    <Modal isOpen={isOpen} onClose={onClose} title={`What’s new in ${version}`} Icon={Sparkles} size="lg" footer={<Button onClick={onClose}>Nice!</Button>}>
        <div className="prose prose-sm prose-invert max-w-none prose-p:text-soft prose-headings:text-content prose-li:text-soft prose-strong:text-content prose-a:text-accent-text">
            <Markdown>{content.replace(HTML_COMMENTS, '')}</Markdown>
        </div>
    </Modal>
);
