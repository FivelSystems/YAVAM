import { useEffect, useState } from 'react';
import { Check, Globe, Loader2, Unplug } from 'lucide-react';
import clsx from 'clsx';
import Modal from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { useLibraryContext } from '../../context/LibraryContext';
import { useScreenContext } from '../../context/ScreenContext';
import { useToasts } from '../../context/ToastContext';
import { planAction, startAction } from '../../services/actions';
import { findMissing, isHubDown, Needed } from '../../services/discover';
import { isHost } from '../../services/host';
import { VarPackage } from '../../types';
import { countOf } from '../../utils/countOf';
import { formatBytes } from '../../utils/format';
import { describeBackendError } from '../../utils/passwordRules';
import { shownName } from '../../utils/shownName';
import { CardPrivacy } from '../library/components/card/cardTypes';
import { RELATION_PICTURE, RelationRow } from '../library/components/RelationRow';
import { PlanPicture } from '../pocket/components/PlanPicture';
import { runningCopies } from '../pocket/planRows';
import { offerKey, splitContent } from '../pocket/pocketContent';
import { useDiscover } from './DiscoverContext';

const isAvailable = ({ filePath, canDownload }: Needed) => filePath !== '' || canDownload;
const sizeOf = (needs: Needed[]) => needs.reduce((sum, { size }) => sum + size, 0);

const Source = ({ need, nameOf, wasOnlineAsked }: { need: Needed; nameOf: (path: string) => string; wasOnlineAsked: boolean }) => {
    if (need.filePath) return <span className="max-w-[45%] truncate text-accent-text">In {nameOf(need.library)}</span>;
    if (need.canDownload) return <span className="text-soft">VaM Hub · {formatBytes(need.size)}</span>;
    if (need.id) return <span className="text-soft">Only from its creator</span>;
    return <span className="font-medium text-danger">{wasOnlineAsked ? 'Not found' : 'Not in your libraries'}</span>;
};

const Session = ({ pkg, privacy }: { pkg: VarPackage; privacy: CardPrivacy }) => {
    const { isOnline, switchOnline, findMissingFor, open } = useDiscover();
    const { libraryOf, nameOf } = useLibraryContext();
    const { addToast } = useToasts();
    const { setScreen } = useScreenContext();
    const [needs, setNeeds] = useState<Needed[] | null>(null);
    const [stage, setStage] = useState<'looking' | 'choosing' | 'starting'>('looking');
    const [wasOnlineAsked, setWasOnlineAsked] = useState(false);
    const [leftOut, setLeftOut] = useState<ReadonlySet<string>>(new Set());
    const [error, setError] = useState('');
    const close = () => findMissingFor(null);

    useEffect(() => {
        let isCurrent = true;
        findMissing(pkg.filePath, false)
            .then(found => { if (isCurrent) { setNeeds(found); setStage('choosing'); } })
            .catch(reason => { if (isCurrent) { setError(describeBackendError(reason)); setStage('choosing'); } });
        return () => { isCurrent = false; };
    }, [pkg.filePath]);

    const lookOnline = async () => {
        setError('');
        setStage('looking');
        try {
            if (isOnline || await switchOnline(true)) {
                setNeeds(await findMissing(pkg.filePath, true));
                setWasOnlineAsked(true);
            }
        } catch (reason) {
            setError(isHubDown(reason) ? 'The VaM Hub isn’t answering. Try again in a while.' : describeBackendError(reason));
        }
        setStage('choosing');
    };

    const picked = (needs ?? []).filter(need => isAvailable(need) && !leftOut.has(need.declared));
    const lacking = (needs ?? []).filter(need => !need.filePath).length;
    const downloadSize = sizeOf(picked.filter(({ filePath }) => !filePath));

    const get = async () => {
        setStage('starting');
        const library = libraryOf(pkg.filePath);
        const content = picked.map(({ filePath, id }) => filePath || offerKey(id));
        const request = { mode: 'install' as const, ...splitContent(content), targets: [library], chosen: [library], includeDependencies: true, includeUsed: false, overrides: {} };
        try {
            const plan = await planAction(request);
            const keys = runningCopies(plan.rows).map(({ copy }) => copy.key);
            if (keys.length === 0) throw new Error('Nothing could be installed here.');
            await startAction(request, keys);
            close();
        } catch (reason) {
            addToast(describeBackendError(reason), 'error');
            setStage('choosing');
        }
    };

    const openInDiscover = (id: string) => {
        close();
        open(id);
        setScreen('discover');
    };

    const toggle = (declared: string) => setLeftOut(previous => {
        const next = new Set(previous);
        if (!next.delete(declared)) next.add(declared);
        return next;
    });

    return (
        <Modal
            isOpen
            size="lg"
            title={`Missing for ${shownName(pkg, privacy)}`} Icon={Unplug} tone="danger"
            description="YAVAM looks in your other libraries first, so nothing is downloaded twice."
            onClose={close}
            isPersistent={stage === 'starting'}
            showCloseButton={stage !== 'starting'}
            footer={(
                <>
                    {picked.length > 0 && <span className="mr-auto text-[13px] text-soft">{downloadSize > 0 ? `${formatBytes(downloadSize, 1)} to download. ` : ''}What they depend on comes along.</span>}
                    <Button variant="secondary" onClick={close} disabled={stage === 'starting'}>Close</Button>
                    <Button disabled={picked.length === 0 || stage === 'looking' || stage === 'starting'} loading={stage === 'starting'} onClick={() => void get()}>Get {countOf(picked.length, 'package')}</Button>
                </>
            )}
        >
            <div className="grid grid-cols-1 gap-3">
                {stage === 'looking' && <p role="status" className="flex items-center gap-2 text-sm text-soft"><Loader2 size={15} className="animate-spin text-accent-text" />Looking…</p>}
                {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
                {needs?.length === 0 && <p className="text-sm text-soft">Nothing is missing any more.</p>}
                <ul className="grid grid-cols-1">
                    {needs?.map(need => {
                        const isPicked = picked.includes(need);
                        const row = (
                            <RelationRow
                                picture={<PlanPicture pkg={{ filePath: need.filePath, online: need.id ? { id: need.id, resourceId: 0, imageUrl: need.imageUrl, canDownload: need.canDownload } : undefined }} privacy={privacy} className={RELATION_PICTURE} iconSize={16} />}
                                name={need.packageName}
                                creator={need.creator}
                                version={need.isOtherVersion ? 'another version' : ''}
                                title={need.declared}
                                status={<Source need={need} nameOf={nameOf} wasOnlineAsked={wasOnlineAsked} />}
                                privacy={privacy}
                                onClick={need.id && !isAvailable(need) ? () => openInDiscover(need.id) : undefined}
                            />
                        );
                        return (
                            <li key={need.declared} className="flex items-center gap-3 min-w-0">
                                {isAvailable(need) ? (
                                    <button
                                        role="checkbox"
                                        aria-checked={isPicked}
                                        aria-label={privacy.hidePackageNames ? 'Hidden name' : need.packageName}
                                        onClick={() => toggle(need.declared)}
                                        className="group flex-1 min-w-0 flex items-center gap-3 text-left"
                                    >
                                        <span aria-hidden="true" className={clsx('w-6 h-6 shrink-0 grid place-items-center rounded-md', isPicked ? 'bg-accent text-accent-ink' : 'bg-content/10 text-transparent')}><Check size={14} strokeWidth={3} /></span>
                                        <span className="flex-1 min-w-0">{row}</span>
                                    </button>
                                ) : <span className="flex-1 min-w-0 pl-9">{row}</span>}
                            </li>
                        );
                    })}
                </ul>
                {stage === 'choosing' && !wasOnlineAsked && lacking > 0 && (
                    <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-content/5 px-4 py-3">
                        <p className="flex-1 min-w-[200px] text-sm text-soft">
                            YAVAM can also look on the VaM Hub. It sends only the names of these packages.
                            {!isOnline && (isHost() ? ' This turns on looking online, which you can turn off again in the settings.' : ' Turn it on at the computer first.')}
                        </p>
                        {(isOnline || isHost()) && <Button variant={picked.length > 0 ? 'secondary' : 'primary'} onClick={() => void lookOnline()}><Globe size={16} />Look online</Button>}
                    </div>
                )}
            </div>
        </Modal>
    );
};

/** Gets the missing dependencies of one package, from the other libraries or from the VaM Hub. */
export const FindMissingDialog = ({ privacy }: { privacy: CardPrivacy }) => {
    const { missingFor } = useDiscover();
    return missingFor && <Session key={missingFor.filePath} pkg={missingFor} privacy={privacy} />;
};
