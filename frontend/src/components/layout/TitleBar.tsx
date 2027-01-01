import { useState } from 'react';
import { Minus, Square, X, Pin } from 'lucide-react';
import { WindowMinimise, WindowToggleMaximise, Quit } from '../../wailsjs/runtime/runtime';

const TitleBar = () => {
    const [isPinned, setIsPinned] = useState(false);

    const handlePin = async () => {
        const newState = !isPinned;
        setIsPinned(newState);
        // @ts-ignore
        await window.go.main.App.SetAlwaysOnTop(newState);
    };

    const handleMaximize = async () => {
        WindowToggleMaximise();
    };

    // @ts-ignore
    const isWeb = !window.go;

    if (isWeb) return null;

    return (
        <div className="h-8 bg-canvas flex justify-between items-center select-none w-full border-b border-line z-50">
            {/* Draggable Area */}
            <div className="flex-1 h-full wails-drag flex items-center px-4 gap-2">
                {/* App Icon/Title can go here if desired */}
                <div className="w-4 h-4 rounded bg-accent shadow-[0_0_10px_rgba(37,99,235,0.5)]"></div>
                <span className="text-xs font-bold text-soft tracking-wider">YAVAM</span>
            </div>

            {/* Window Controls - Desktop Only */}
            {!isWeb && (
                <div className="flex h-full">
                    <button
                        onClick={handlePin}
                        className={`px-3 h-full flex items-center justify-center transition-colors ${isPinned ? 'text-accent-text bg-accent/10' : 'text-muted hover:bg-surface hover:text-content'
                            }`}
                        title={isPinned ? "Unpin from Top" : "Pin to Top"}
                    >
                        {isPinned ? <Pin size={14} fill="currentColor" /> : <Pin size={14} />}
                    </button>
                    <div className="w-px h-1/2 bg-surface my-auto mx-1"></div>
                    <button
                        onClick={WindowMinimise}
                        className="px-4 h-full flex items-center justify-center text-soft hover:bg-surface hover:text-content transition-colors"
                    >
                        <Minus size={16} />
                    </button>
                    <button
                        onClick={handleMaximize}
                        className="px-4 h-full flex items-center justify-center text-soft hover:bg-surface hover:text-content transition-colors"
                    >
                        <Square size={14} />
                    </button>
                    <button
                        onClick={Quit}
                        className="px-4 h-full flex items-center justify-center text-soft hover:bg-danger/85 hover:text-status-ink transition-colors"
                    >
                        <X size={16} />
                    </button>
                </div>
            )}
        </div>
    );
};

export default TitleBar;
