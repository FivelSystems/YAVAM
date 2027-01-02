import { Trash2 } from 'lucide-react';
import { PICKED_PICTURE, TileTick } from '../../../components/ui/PictureTile';
import { toneStyle } from '../../../components/ui/toneStyle';

/** In every section of Cleanup a mark means "will be deleted". What stays looks as it always does. */
export const GOING_TONE = toneStyle('var(--danger)');
export const goingPicture = (isGoing: boolean) => isGoing && PICKED_PICTURE;
export const goingThumbnail = (isGoing: boolean) => isGoing && 'saturate-[.35] brightness-50';
export const goingTitle = (isGoing: boolean) => (isGoing ? 'Will be deleted. Press to keep it.' : 'Stays. Press to delete it.');

export const GoingMark = ({ isGoing }: { isGoing: boolean }) => <TileTick key={String(isGoing)} isOn={isGoing} icon={<Trash2 size={13} strokeWidth={2.6} />} />;
