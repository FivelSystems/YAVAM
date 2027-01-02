import { ArrowUpCircle, Check, Download, ExternalLink, Lock, LucideIcon, Unplug } from 'lucide-react';
import { OnlineListing, Price } from '../../services/discover';
import { QUIET_STICKER } from '../library/components/card/cardShape';
import type { CaptionedPackage } from '../library/components/card/CardCaption';

const PRICES: Record<Price, string> = { free: '', paid: 'Paid', 'early-access': 'Early access' };
const NEWS_STICKER = 'bg-accent text-accent-ink border-edge';

/** The price comes from the page and "External" from where the file is, so a package can be both. */
export const offerLabel = ({ price, canDownload }: Pick<OnlineListing, 'price' | 'canDownload'>) =>
    [PRICES[price], canDownload ? '' : 'External'].filter(Boolean).join(' · ');

export interface ListingMark {
    label: string;
    Icon: LucideIcon;
    className: string;
}

/** The one thing worth saying about an online package. Free and not installed is the normal case and gets no mark. */
export const markOf = (listing: OnlineListing, isDownloading: boolean): ListingMark | null => {
    const { hasUpdate, price, canDownload, neededBy } = listing;
    if (isDownloading) return { label: 'Downloading', Icon: Download, className: NEWS_STICKER };
    if (hasUpdate) return { label: 'Update', Icon: ArrowUpCircle, className: canDownload ? NEWS_STICKER : QUIET_STICKER };
    if (isInstalled(listing)) return { label: 'Installed', Icon: Check, className: QUIET_STICKER };
    if (price !== 'free') return { label: offerLabel(listing), Icon: canDownload ? Lock : ExternalLink, className: QUIET_STICKER };
    if (neededBy > 0) return { label: 'Missing here', Icon: Unplug, className: 'bg-warning text-status-ink border-edge' };
    return canDownload ? null : { label: offerLabel(listing), Icon: ExternalLink, className: QUIET_STICKER };
};

export const captionOf = ({ title, fileName, creator, version }: OnlineListing): CaptionedPackage =>
    ({ fileName: fileName || title, meta: { packageName: title, creator, version: version.replace(/^v/i, '') } });

/** Whether a library has this version or a newer one. */
export const isInstalled = ({ installedIn, hasUpdate }: OnlineListing) => installedIn.length > 0 && !hasUpdate;

/** Whether installing it would bring something new. */
export const isInstallable = (listing: OnlineListing) => listing.canDownload && listing.fileName !== '' && !isInstalled(listing);
