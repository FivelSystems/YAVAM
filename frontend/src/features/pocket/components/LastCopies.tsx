import { useState } from 'react';
import { CloudOff } from 'lucide-react';
import { LostOnline, PlannedPackage } from '../../../services/actions';
import { takenDownFacts } from '../../library/takenDownWords';
import { CardPrivacy } from '../../library/components/card/cardTypes';
import { shownPlanName } from '../actionWords';
import { PlanPicture } from './PlanPicture';

const SHOWN_AT_FIRST = 3;

export interface LostPackage { pkg: PlannedPackage; lost: LostOnline }

interface LastCopiesProps {
    packages: LostPackage[];
    /** This device can't open every library, and must not learn what the others hold. */
    isPartial: boolean;
    /** Says which libraries may hold a copy YAVAM does not know about, or nothing. */
    doubt: string;
    privacy: CardPrivacy;
}

/** The one loss nobody can undo later, so it comes first and can show every package. */
export const LastCopies = ({ packages, isPartial, doubt, privacy }: LastCopiesProps) => {
    const [showsAll, setShowsAll] = useState(false);
    const count = packages.length, isOne = count === 1;
    const shown = showsAll ? packages : packages.slice(0, SHOWN_AT_FIRST);
    const isOnlyVersion = packages.every(({ lost }) => lost.older);
    const title = isPartial
        ? `${isOne ? 'This was' : `${count.toLocaleString()} packages were`} taken down, and no library you can open has another copy`
        : `${doubt ? 'Maybe your' : 'Your'} last ${isOne ? 'copy of a package that was' : `copies of ${count.toLocaleString()} packages that were`} taken down`;
    const what = isOnlyVersion ? (isOne ? 'this version' : 'these versions') : isOne ? 'it' : 'them';
    return (
        <section role="alert" className="grid grid-cols-1 gap-3 px-4 py-4 rounded-2xl bg-danger/15 outline outline-2 -outline-offset-2 outline-danger">
            <header className="flex items-center gap-3">
                <CloudOff size={26} className="shrink-0 text-danger" />
                <div className="min-w-0">
                    <b className="text-[17px] leading-[22px] text-content">{title}</b>
                    <p className="text-sm text-soft">You may not be able to get {what} again.{doubt}</p>
                </div>
            </header>
            <ul className="grid grid-cols-1 gap-1">
                {shown.map(({ pkg, lost }) => (
                    <li key={lost.key} className="flex items-center gap-2.5 min-h-12">
                        <PlanPicture pkg={pkg} privacy={privacy} className="w-10 h-10 shrink-0 rounded-md overflow-hidden" iconSize={16} />
                        <div className="min-w-0 [overflow-wrap:anywhere]">
                            <b className="block text-sm text-content">{shownPlanName(pkg, privacy)}</b>
                            <small className="block text-[13px] leading-[18px] text-soft">{[!privacy.hideCreatorNames && pkg.creator, `v${pkg.version}`, takenDownFacts(lost)].filter(Boolean).join(' · ')}</small>
                        </div>
                    </li>
                ))}
            </ul>
            {shown.length < count && <button type="button" onClick={() => setShowsAll(true)} className="justify-self-start min-h-11 md:min-h-0 text-sm font-bold text-accent-text hover:underline">Show all {count.toLocaleString()}</button>}
        </section>
    );
};
