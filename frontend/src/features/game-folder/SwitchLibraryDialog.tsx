import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { FolderSync, Loader2, Unplug } from 'lucide-react';
import { useLibraryContext } from '../../context/LibraryContext';
import { Outsider, planSwitch, switchLibrary, SwitchPlan } from '../../services/librarySwitch';
import { countOf } from '../../utils/countOf';
import { describeBackendError } from '../../utils/passwordRules';
import { RELATION_PICTURE, RelationRow, RowPrivacy } from '../library/components/RelationRow';
import { FormDialog } from '../library-manager/dialogs/FormDialog';
import { useLibraryWindow } from '../library-manager/LibraryWindowContext';
import { PlanPicture } from '../pocket/components/PlanPicture';
import { SettingError } from '../settings/components/SettingRow';
import { partsOf, STAY_REASONS, whatIsWrong } from './pauseWords';

const ROWS_SHOWN = 100;

interface OutsiderListProps {
    outsiders: Outsider[];
    isMoving: boolean;
    privacy: RowPrivacy;
}

const OutsiderList = ({ outsiders, isMoving, privacy }: OutsiderListProps) => (
    <ul aria-label="Packages outside AddonPackages" className="max-h-[190px] md:max-h-[260px] overflow-y-auto custom-scrollbar rounded-xl bg-content/5 px-3.5 py-1">
        {outsiders.slice(0, ROWS_SHOWN).map(({ filePath, fileName, folder, stays }) => {
            const { creator, name, version } = partsOf(fileName);
            const moves = isMoving && !stays;
            return (
                <li key={filePath}>
                    <RelationRow
                        picture={<PlanPicture pkg={{ filePath }} privacy={privacy} className={RELATION_PICTURE} iconSize={16} />}
                        name={name}
                        creator={creator}
                        version={[`v${version}`, folder, STAY_REASONS[stays]].filter(Boolean).join(' · ')}
                        title={filePath}
                        status={<span className={clsx('shrink-0 font-semibold', moves ? 'text-go' : 'text-muted')}>{moves ? 'Moves' : 'Stays'}</span>}
                        privacy={privacy}
                    />
                </li>
            );
        })}
        {outsiders.length > ROWS_SHOWN && <li className="py-2 text-[13px] text-muted">And {(outsiders.length - ROWS_SHOWN).toLocaleString()} more</li>}
    </ul>
);

interface ChoiceProps {
    isOn: boolean;
    title: string;
    note: string;
    onPick: () => void;
}

const Choice = ({ isOn, title, note, onPick }: ChoiceProps) => (
    <label className={clsx('flex items-start gap-3 rounded-xl px-3.5 py-3 cursor-pointer', isOn ? 'bg-accent/15' : 'bg-content/5 hover:bg-content/10')}>
        <input type="radio" name="outsiders" checked={isOn} onChange={onPick} className="mt-0.5 w-[18px] h-[18px] shrink-0 accent-[var(--accent)]" />
        <span className="min-w-0"><b className="block font-semibold text-content">{title}</b><small className="block text-[13px] text-soft">{note}</small></span>
    </label>
);

const useSwitchPlan = (library: string) => {
    const [plan, setPlan] = useState<SwitchPlan | null>(null);
    const [error, setError] = useState('');
    useEffect(() => {
        let isCurrent = true;
        planSwitch(library)
            .then(next => { if (isCurrent) setPlan(next); })
            .catch(failure => { if (isCurrent) setError(describeBackendError(failure)); });
        return () => { isCurrent = false; };
    }, [library]);
    return { plan, error };
};

/** The way from a folder the game does not load to AddonPackages. It shows what would move before anything does. */
export const SwitchLibraryDialog = ({ path, privacy }: { path: string; privacy: RowPrivacy }) => {
    const { nameOf, removeLibrary } = useLibraryContext();
    const { close, closeAll } = useLibraryWindow();
    const [name] = useState(() => nameOf(path));
    const { plan, error } = useSwitchPlan(path);
    const [wantsMove, setWantsMove] = useState(true);

    if (!plan) {
        return (
            <FormDialog title={`Switch ${name} to AddonPackages`} Icon={FolderSync} confirmLabel="Switch" cancelLabel="Not now" isReady={false} onConfirm={async () => undefined} onClose={close}>
                {error ? <SettingError>{error}</SettingError> : <p role="status" className="flex items-center gap-2"><Loader2 size={15} className="animate-spin text-accent-text" />Looking at the packages…</p>}
            </FormDialog>
        );
    }

    const { kind, isTwin, isUnscanned, outsiders } = plan;
    const movable = isTwin ? [] : outsiders.filter(({ stays }) => !stays);
    const isMoving = wantsMove && movable.length > 0;
    const isOne = outsiders.length === 1;
    const left = outsiders.length - movable.length;
    const disappears = (count: number) => (count === 1 ? 'It stays where it is, and YAVAM no longer shows it here.' : 'They stay where they are, and YAVAM no longer shows them here.');
    const summary = outsiders.length > 0 && (
        <>
            <p><b className="text-content">{countOf(outsiders.length, 'package')}</b> {isOne ? 'is' : 'are'} outside <b className="text-content">AddonPackages</b>, and VaM does not load {isOne ? 'it' : 'them'} from there.</p>
            <OutsiderList outsiders={outsiders} isMoving={isMoving} privacy={privacy} />
        </>
    );
    const unscanned = isUnscanned && <p className="text-warning">This library was not read completely yet, so there may be more packages than listed. Scan it first to be sure.</p>;

    if (isTwin) {
        const remove = async () => { if (await removeLibrary(path)) closeAll(); };
        return (
            <FormDialog title={`Remove ${name} from the list?`} Icon={Unplug} confirmLabel="Remove from the list" cancelLabel="Not now" onConfirm={remove} onClose={close}>
                <p>{name} {whatIsWrong(kind)}. The game’s AddonPackages folder is already in YAVAM as <b className="text-content">{nameOf(plan.target)}</b>, so you don’t need both. <b className="text-content">No file is deleted.</b></p>
                {summary}
                {outsiders.length > 0 && <p>{disappears(outsiders.length)} To use {isOne ? 'it' : 'them'} in VaM, move {isOne ? 'it' : 'them'} into AddonPackages yourself.</p>}
                {unscanned}
            </FormDialog>
        );
    }

    const start = async () => {
        await switchLibrary(path, isMoving ? movable.map(({ filePath }) => filePath) : []);
        closeAll();
    };
    return (
        <FormDialog title={`Switch ${name} to AddonPackages`} Icon={FolderSync} confirmLabel={isMoving ? `Move ${movable.length.toLocaleString()} and switch` : 'Switch'} cancelLabel="Not now" onConfirm={start} onClose={close}>
            {kind !== 'game' && <p>{name} {whatIsWrong(kind)}. After the switch, it shows the packages in the game’s <b className="text-content">AddonPackages</b> folder.</p>}
            {kind === 'game' && outsiders.length === 0 && <p>{name} {whatIsWrong(kind)}, but all its packages are already in <b className="text-content">AddonPackages</b>. Only the folder YAVAM looks in changes.</p>}
            {summary}
            {movable.length > 0 && (
                <div role="radiogroup" aria-label="What should happen to them?" className="grid gap-1.5">
                    <Choice
                        isOn={wantsMove} onPick={() => setWantsMove(true)}
                        title={`${left > 0 ? `Move ${movable.length.toLocaleString()} of ${outsiders.length.toLocaleString()}` : `Move ${isOne ? 'it' : 'them'}`} and switch (suggested)`}
                        note={`VaM can load ${movable.length === 1 ? 'it' : 'them'} from then on.${left > 0 ? ` The other ${left.toLocaleString()} ${left === 1 ? 'stays' : 'stay'} where ${left === 1 ? 'it is' : 'they are'}, and YAVAM no longer shows ${left === 1 ? 'it' : 'them'} here.` : ''}`}
                    />
                    <Choice isOn={!wantsMove} onPick={() => setWantsMove(false)} title="Only switch" note={disappears(outsiders.length)} />
                </div>
            )}
            {movable.length === 0 && outsiders.length > 0 && (
                <p>
                    {disappears(outsiders.length)}
                    {kind === 'above' && ` YAVAM does not move ${isOne ? 'it' : 'them'}, because ${isOne ? 'it' : 'they'} may not belong to this game. To keep seeing ${isOne ? 'it' : 'them'}, add ${isOne ? 'its' : 'their'} folder as a library of its own.`}
                    {kind !== 'above' && ` To use ${isOne ? 'it' : 'them'} in VaM, move ${isOne ? 'it' : 'them'} into AddonPackages yourself.`}
                </p>
            )}
            {unscanned}
            <p className="text-muted">The library keeps its name, sharing settings, ratings and favourites. It only switches when every file has arrived.</p>
        </FormDialog>
    );
};
