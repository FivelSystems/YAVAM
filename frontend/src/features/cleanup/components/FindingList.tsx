import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { ScreenNotice } from '../../../components/common/ScreenNotice';
import { Button } from '../../../components/ui/Button';
import { TileWall } from '../../../components/ui/TileWall';
import { CleanupKind } from '../../../types';
import { packLines } from '../../../utils/packLines';
import { RowPrivacy } from '../../library/components/RelationRow';
import { DuplicateSet, Finding } from '../cleanupFindings';
import { CLEANUP_KINDS } from '../kinds';
import { CleanupSelection } from '../useCleanupSelection';
import { DuplicateCard } from './DuplicateCard';
import { FindingTile } from './FindingTile';
import { ShowPackageMenu } from './MenuArea';

const PAGE_LENGTH = 120;

interface FindingListProps {
    kind: CleanupKind;
    /** What is listed of this kind. */
    shown: Finding[];
    selection: CleanupSelection;
    privacy: RowPrivacy;
    onShowMenu: ShowPackageMenu;
}

export const FindingList = ({ kind, shown, selection, privacy, onShowMenu }: FindingListProps) => {
    const { findings: { duplicateSets, byKind }, isPicked, pick, ignore, online } = selection;
    const [limit, setLimit] = useState(PAGE_LENGTH);
    const total = kind === 'duplicate' ? duplicateSets.length : shown.length;
    const toggle = (finding: Finding) => pick([finding], !isPicked(finding));

    if (total === 0) {
        const isTidy = !online.isAsking && Object.values(byKind).every(found => found.length === 0);
        const label = kind === 'online' ? 'packages to free up' : CLEANUP_KINDS.find(({ id }) => id === kind)!.label.toLowerCase();
        return <ScreenNotice Icon={Sparkles} title={isTidy ? 'All tidy' : `No ${label}`}><p>{isTidy ? 'There is nothing to clean up in this library.' : kind === 'online' ? 'None of these is on the VaM Hub at no cost as the very same file.' : 'Nothing to do here.'}</p></ScreenNotice>;
    }

    const renderSets = (columns: number) => {
        const spanOf = ({ copies }: DuplicateSet) => Math.min(columns, copies.length);
        return packLines(duplicateSets.slice(0, limit), columns, spanOf).map(set => (
            <div key={set.key} className="min-w-0" style={{ gridColumn: `span ${spanOf(set)}` }}>
                <DuplicateCard set={set} across={spanOf(set)} privacy={privacy} isPicked={isPicked} onToggle={toggle} onIgnore={() => ignore(...set.copies.map(copy => copy.pkg))} onShowMenu={onShowMenu} />
            </div>
        ));
    };
    const more = total > limit && (
        <Button variant="secondary" onClick={() => setLimit(limit + PAGE_LENGTH)}>
            Show {Math.min(PAGE_LENGTH, total - limit)} more of {total.toLocaleString()}
        </Button>
    );

    return (
        <TileWall footer={more}>
            {columns => (kind === 'duplicate' ? renderSets(columns) : shown.slice(0, limit).map(finding => (
                <FindingTile key={finding.pkg.filePath} finding={finding} isPicked={isPicked(finding)} privacy={privacy} onToggle={() => toggle(finding)} onIgnore={() => ignore(finding.pkg)} onShowMenu={onShowMenu} />
            )))}
        </TileWall>
    );
};
