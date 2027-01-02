import { FolderInput, PocketKnife } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { useIsPhone } from '../../../hooks/useIsPhone';
import { OnlineListing } from '../../../services/discover';
import { CardPrivacy } from '../../library/components/card/cardTypes';
import { FAN_PICTURE, FAN_SIZE, SelectionBarFrame } from '../../library/components/SelectionBarFrame';
import { ListingActions } from '../useListingActions';
import { OnlinePicture } from './OnlinePicture';

interface OnlineSelectionBarProps {
    selected: OnlineListing[];
    privacy: CardPrivacy;
    actions: ListingActions;
    onSelectPage?: () => void;
    onShowMenu: (e: React.MouseEvent) => void;
    onClear: () => void;
}

/** What can be done with the picked online packages. */
export const OnlineSelectionBar = ({ selected, privacy, actions, onSelectPage, onShowMenu, onClear }: OnlineSelectionBarProps) => {
    const isPhone = useIsPhone();
    const ready = selected.filter(actions.canInstallThis);
    const putInPocket = () => {
        actions.addToPocket(ready);
        onClear();
    };
    return (
        <SelectionBarFrame
            selected={selected}
            fan={selected.slice(-FAN_SIZE).map(({ id, imageUrl }) => <OnlinePicture key={id} source={imageUrl} privacy={privacy} className={FAN_PICTURE} iconSize={14} />)}
            onSelectPage={onSelectPage}
            onShowMenu={onShowMenu}
            onClear={onClear}
        >
            {ready.length > 0 ? (
                <>
                    <Button aria-label="Add to pocket" title={isPhone ? 'Add to pocket' : undefined} onClick={putInPocket} className="max-md:px-3" icon={<PocketKnife size={17} />}><span className="max-md:hidden">Add to pocket</span></Button>
                    <Button variant="secondary" aria-label={`Install ${ready.length}…`} onClick={() => actions.install(ready)} className="text-go" icon={<FolderInput size={16} />}><span className="max-[1100px]:hidden">Install</span> {ready.length.toLocaleString()}</Button>
                </>
            ) : <span className="text-[13px] text-soft">Nothing to install</span>}
        </SelectionBarFrame>
    );
};
