import { ReactNode } from 'react';
import clsx from 'clsx';
import { AlertTriangle, DownloadCloud, Files, FileSearch, HardDrive, HelpCircle, LucideIcon, ShieldCheck, Trash2, Unplug } from 'lucide-react';
import { useLibraryContext } from '../../../context/LibraryContext';
import { ActionPlan, PackageUser, PlannedPackage } from '../../../services/actions';
import { isHost } from '../../../services/host';
import { isOwnUseUnknown } from '../../../services/ownFiles';
import { countOf } from '../../../utils/countOf';
import { listed } from '../../../utils/listed';
import { formatBytes } from '../../../utils/format';
import { NamePrivacy } from '../../../utils/shownName';
import { countOwnFiles, describeGap, gamesOf, nameOwnFiles } from '../../own-files/ownFileWords';
import { shownPlanName } from '../actionWords';
import { isRunning, runningCopies } from '../planRows';

const NAMES_SHOWN = 3;
type Tone = 'danger' | 'warning' | 'safe' | 'plain';
const TONES: Record<Tone, string> = { danger: 'bg-danger/15 [&>svg]:text-danger', warning: 'bg-warning/15 [&>svg]:text-warning', safe: 'bg-go/10 [&>svg]:text-go', plain: 'bg-content/5 [&>svg]:text-soft' };

const Point = ({ tone = 'plain', Icon, title, children }: { tone?: Tone; Icon: LucideIcon; title: string; children: ReactNode }) => (
    <li className={clsx('flex gap-3 px-4 py-3 rounded-xl text-sm text-soft', TONES[tone])}>
        <Icon size={18} className="mt-0.5 shrink-0" />
        <div className="min-w-0 [overflow-wrap:anywhere]"><b className="text-content">{title}</b><p>{children}</p></div>
    </li>
);

/** The last step before anything is removed: from where, what breaks, what cannot be replaced and what stays. */
export const RemovalConfirm = ({ plan, privacy }: { plan: ActionPlan; privacy: NamePrivacy }) => {
    const { nameOf } = useLibraryContext();
    const removal = plan.removal!;
    const going = runningCopies(plan.rows);
    const libraries = [...new Set(going.map(({ copy }) => copy.library))];
    const packagesOf = (keys: string[]) => plan.rows.filter(({ key }) => keys.includes(key)).map(row => row.package);

    const names = (packages: (PlannedPackage | PackageUser)[], total = packages.length) => {
        if (privacy.hidePackageNames) return total === 1 ? 'the package' : 'some packages';
        const shown = packages.slice(0, NAMES_SHOWN).map(pkg => shownPlanName(pkg, privacy));
        return total > shown.length ? `${shown.join(', ')} and ${(total - shown.length).toLocaleString()} more` : listed(shown);
    };

    const again = packagesOf(removal.again);
    const lost = packagesOf(removal.lastCopies.filter(key => !removal.again.includes(key)));
    const paid = packagesOf(removal.paid);
    const twins = removal.keptTwins.length;
    const packages = plan.rows.filter(isRunning).length;
    const { here = null, away = null, spare = [] } = removal.own ?? {};
    const ownFiles = plan.ownFiles ?? '';
    const spareNote = spare.length > 0 && ` ${listed(spare.map(nameOf))} still ${spare.length === 1 ? 'has' : 'have'} a copy of some of it${here ? ', but the game can’t load it from there' : ''}.`;

    return (
        <div className="grid grid-cols-1 gap-5 max-w-3xl mx-auto px-5 sm:px-7 py-5">
            <h3 className="text-2xl font-semibold text-content [overflow-wrap:anywhere]">Delete {countOf(packages, 'package')} from {libraries.length === 1 ? nameOf(libraries[0]) : `${libraries.length} libraries`}?</h3>
            <div className="grid grid-cols-1 gap-2.5">
                {libraries.map(library => {
                    const here = going.filter(({ copy }) => copy.library === library);
                    return (
                        <section key={library} className="px-4 py-3 rounded-xl bg-raised text-sm">
                            <header className="flex items-center gap-2.5">
                                <HardDrive size={17} className="shrink-0 text-soft" />
                                <b className="min-w-0 truncate text-content">{nameOf(library)}</b>
                                <span className="ml-auto shrink-0 text-soft">{countOf(here.length, 'file')} · {formatBytes(here.reduce((sum, { copy }) => sum + copy.size, 0), 1)}</span>
                            </header>
                            {isHost() && <small className="block text-[13px] text-muted break-all">{library}</small>}
                            <p className="mt-1 text-soft [overflow-wrap:anywhere]">{names(here.map(({ row }) => row.package))}</p>
                        </section>
                    );
                })}
            </div>
            <ul className="grid grid-cols-1 gap-2">
                {removal.brokenCount > 0 && (
                    <Point tone="danger" Icon={Unplug} title={`${countOf(removal.brokenCount, 'package')} will stop working properly`}>
                        {names(removal.broken, removal.brokenCount)} still {removal.brokenCount === 1 ? 'depends' : 'depend'} on something you are removing.
                    </Point>
                )}
                {here && (
                    <Point tone="danger" Icon={Files} title={`${countOwnFiles(here)} will stop working properly`}>
                        {nameOwnFiles(here, privacy)} {here.count === 1 ? 'uses' : 'use'} something you are removing.{spareNote}
                    </Point>
                )}
                {away && (
                    <Point tone="danger" Icon={Files} title={`${countOwnFiles(away)} ${away.count === 1 ? 'needs' : 'need'} this`}>
                        {nameOwnFiles(away, privacy)} {away.count === 1 ? 'uses' : 'use'} something you are removing, and {gamesOf(away).length > 0 ? listed(gamesOf(away)) : 'the game'} has no copy of its own.{!here && spareNote}
                    </Point>
                )}
                {isOwnUseUnknown(ownFiles) && (
                    <Point tone="warning" Icon={FileSearch} title={ownFiles === 'reading' ? 'Your own files are not read yet' : 'Not all of your own files could be read'}>
                        {describeGap(ownFiles, packages === 1 ? 'this package' : 'these packages')}{(removal.keptUnread ?? 0) > 0 && ` ${countOf(removal.keptUnread!, 'dependent file')} ${removal.keptUnread === 1 ? 'stays' : 'stay'} for now.`}
                    </Point>
                )}
                {plan.unscanned.length > 0 && (
                    <Point tone="warning" Icon={HelpCircle} title="Not everything was checked">
                        {listed(plan.unscanned.map(nameOf))} {plan.unscanned.length === 1 ? 'was' : 'were'} never scanned to the end, so YAVAM may not know about every package that depends on these.
                    </Point>
                )}
                {lost.length > 0 && (
                    <Point tone="warning" Icon={AlertTriangle} title={lost.length === 1 ? 'You will have no copy left' : `You will have no copy left of ${lost.length.toLocaleString()} packages`}>
                        No library will have {names(lost)} after this.
                        {paid.length > 0 && <> <strong className="text-content">{names(paid)} {paid.length === 1 ? 'is' : 'are'} paid content</strong>, so you may not be able to download {paid.length === 1 ? 'it' : 'them'} again.</>}
                    </Point>
                )}
                {again.length > 0 && (
                    <Point tone="safe" Icon={DownloadCloud} title={`${countOf(again.length, 'package')} can be downloaded again`}>
                        {names(again)} {again.length === 1 ? 'is' : 'are'} free on the VaM Hub today. Creators can take packages down, so keep what you could not do without.
                    </Point>
                )}
                <Point Icon={Trash2} title="The files go to the Recycle Bin">
                    VaM can no longer load them. You can restore them until the Recycle Bin is emptied. On a drive without a Recycle Bin, nothing is deleted.
                </Point>
                {(removal.keptForOthers > 0 || removal.untouched.length > 0 || twins > 0) && (
                    <Point tone="safe" Icon={ShieldCheck} title="What stays">
                        {twins > 0 && <>Another copy of {countOf(twins, 'package')}, in the folder it is in now. </>}
                        {removal.keptForOthers > 0 && <>{countOf(removal.keptForOthers, 'file')} that other packages{ownFiles && ownFiles !== 'off' && ' or your own files'} depend on. </>}
                        {removal.untouched.length > 0 && <>The copies in {listed(removal.untouched.map(nameOf))}.</>}
                    </Point>
                )}
            </ul>
        </div>
    );
};
