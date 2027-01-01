import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Heart, Star } from 'lucide-react';
import { RatingFavoriteControl } from '../../../../components/ui/RatingFavoriteControl';
import { useDismissOnOutsideInteraction } from '../../../../hooks/useDismissOnOutsideInteraction';
import { VarPackage } from '../../../../types';

const POPOVER_GAP_PX = 6;
const POPOVER_WIDTH_PX = 150;

export interface RatingHandlers {
    onRate: (pkg: VarPackage, rating: number) => void;
    onToggleFavorite: (pkg: VarPackage, favorite: boolean) => void;
}

/**
 * The rating and favourite of a package, which opens their editor when pressed.
 * Absent while a package has neither: the menus are where the first rating is given.
 */
export const RatingBadge = ({ pkg, onRate, onToggleFavorite }: { pkg: VarPackage } & RatingHandlers) => {
    const [isOpen, setIsOpen] = useState(false);
    const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const popoverRef = useRef<HTMLDivElement>(null);
    const isEmpty = !pkg.rating && !pkg.isFavorite;

    useLayoutEffect(() => {
        const box = isOpen && triggerRef.current?.getBoundingClientRect();
        if (box) setPosition({ top: box.bottom + POPOVER_GAP_PX, left: Math.max(0, Math.min(box.left, window.innerWidth - POPOVER_WIDTH_PX)) });
    }, [isOpen]);

    useEffect(() => { if (isEmpty) setIsOpen(false); }, [isEmpty]);

    useDismissOnOutsideInteraction({ insideRefs: [triggerRef, popoverRef], onDismiss: () => setIsOpen(false), enabled: isOpen });

    if (isEmpty) return null;

    return (
        <>
            <button
                ref={triggerRef}
                onClick={e => { e.stopPropagation(); setIsOpen(!isOpen); }}
                title="Rating & favourite"
                className="shrink-0 inline-flex items-center gap-1 text-xs font-bold text-star"
            >
                {pkg.isFavorite && <Heart size={12} className="fill-heart text-heart" />}
                {!!pkg.rating && <span className="inline-flex items-center gap-0.5"><Star size={11} className="fill-star" />{pkg.rating}</span>}
            </button>
            {createPortal(
                <AnimatePresence>
                    {isOpen && position && (
                        <motion.div
                            ref={popoverRef}
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.9 }}
                            transition={{ duration: 0.12 }}
                            onClick={e => e.stopPropagation()}
                            className="fixed z-50 px-3 py-1.5 rounded-xl bg-float shadow-floating"
                            style={position}
                        >
                            <RatingFavoriteControl
                                rating={pkg.rating ?? 0}
                                isFavorite={!!pkg.isFavorite}
                                onRate={rating => onRate(pkg, rating)}
                                onToggleFavorite={() => onToggleFavorite(pkg, !pkg.isFavorite)}
                                layout="compact"
                                size={14}
                            />
                        </motion.div>
                    )}
                </AnimatePresence>,
                document.body,
            )}
        </>
    );
};
