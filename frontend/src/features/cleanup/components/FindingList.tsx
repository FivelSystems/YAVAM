import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { CleanupKind } from '../../../types';
import { RowPrivacy } from '../../library/components/RelationRow';
import { Finding } from '../cleanupFindings';
import { CLEANUP_KINDS } from '../kinds';
import { CleanupSelection } from '../useCleanupSelection';
import { ScreenNotice } from '../../../components/common/ScreenNotice';
import { DuplicateCard } from './DuplicateCard';
import { FindingTile } from './FindingTile';

const PAGE_LENGTH = 120;

interface FindingListProps {
    kind: CleanupKind;
    selection: CleanupSelection;
    privacy: RowPrivacy;
}

export const FindingList = ({ kind, selection, privacy }: FindingListProps) => {
    const { findings: { duplicateSets, byKind }, isPicked, pick, ignore } = selection;
    const [limit, setLimit] = useState(PAGE_LENGTH);
    const total = kind === 'duplicate' ? duplicateSets.length : byKind[kind].length;
    const toggle = (finding: Finding) => pick([finding], !isPicked(finding));

    if (total === 0) {
        const isTidy = Object.values(byKind).every(found => found.length === 0);
        const label = CLEANUP_KINDS.find(({ id }) => id === kind)!.label.toLowerCase();
        return <ScreenNotice Icon={Sparkles} title={isTidy ? 'All tidy' : `No ${label}`}><p>{isTidy ? 'There is nothing to clean up in this library.' : kind === 'online' ? 'Nothing here is free on the VaM Hub in the same version and unused by other packages.' : 'Nothing to do here.'}</p></ScreenNotice>;
    }

    return (
        <div className="grid gap-4">
            {kind === 'duplicate' ? (
                <div className="grid md:flex md:flex-wrap items-start gap-3">
                    {duplicateSets.slice(0, limit).map(set => (
                        <DuplicateCard key={set.key} set={set} privacy={privacy} isPicked={isPicked} onToggle={toggle} onIgnore={() => ignore(...set.copies.map(copy => copy.pkg))} />
                    ))}
                </div>
            ) : (
                <div className="grid grid-cols-2 md:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
                    {byKind[kind].slice(0, limit).map(finding => (
                        <FindingTile key={finding.pkg.filePath} finding={finding} isPicked={isPicked(finding)} privacy={privacy} onToggle={() => toggle(finding)} onIgnore={() => ignore(finding.pkg)} />
                    ))}
                </div>
            )}
            {total > limit && (
                <Button variant="secondary" className="justify-self-center" onClick={() => setLimit(limit + PAGE_LENGTH)}>
                    Show {Math.min(PAGE_LENGTH, total - limit)} more of {total.toLocaleString()}
                </Button>
            )}
        </div>
    );
};
