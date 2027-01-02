import { ToastAction, ToastItem } from '../../components/ui/Toast';
import { Job, JobKind, Trouble } from '../../services/jobs';
import { countOf } from '../../utils/countOf';
import { formatBytes } from '../../utils/format';

const WORDS: Record<JobKind, { doing: string; done: string }> = {
    enable: { doing: 'Enabling', done: 'enabled' },
    disable: { doing: 'Disabling', done: 'disabled' },
    delete: { doing: 'Deleting', done: 'deleted' },
    install: { doing: 'Installing', done: 'installed' },
    zip: { doing: 'Saving', done: 'saved' },
    duplicate: { doing: 'Copying', done: 'copied' },
    switch: { doing: 'Moving', done: 'moved' },
};

export const TROUBLES: Record<Trouble, { short: string; note: string }> = {
    busy: { short: 'In use by another program', note: 'Another program is using them. Close Virt-A-Mate and try again.' },
    gone: { short: 'Moved or deleted meanwhile', note: 'They were moved or deleted in the meantime.' },
    changed: { short: 'Changed meanwhile', note: 'They changed in the meantime, so they were left alone.' },
    differs: { short: 'Not the same as the copy that stays', note: 'Their contents differ from the copy that stays, so they were left alone.' },
    taken: { short: 'Another file has that name', note: 'Another file already has that name there.' },
    'no-bin': { short: 'This drive has no Recycle Bin', note: 'The drive has no Recycle Bin, and YAVAM never deletes for good.' },
    denied: { short: 'No access', note: 'Windows does not let YAVAM change them.' },
    unobtainable: { short: 'Cannot be downloaded again', note: 'The VaM Hub does not hand out exactly the same file at no cost, so they were kept.' },
    damaged: { short: 'The download was not complete', note: 'What arrived was not a complete package, so nothing was saved.' },
    unlisted: { short: 'Done, but the list is out of date', note: 'The files are done, but the list could not be updated. Scan the library again.' },
    full: { short: 'No space left', note: '' },
    offline: { short: 'The source stopped answering', note: '' },
};

const MINUTE_S = 60;
const MIN_SAMPLE_MS = 1500;

const wasOrWere = (count: number) => (count === 1 ? 'was' : 'were');
const filesOf = (count: number) => countOf(count, 'file');
/** One file is made out of everything, so stopping or failing leaves nothing. */
const isWhole = ({ kind }: Job) => kind === 'zip';

export const isActive = (job: Job) => job.state !== 'ended';
export const doneWord = ({ kind }: Job) => WORDS[kind].done;
export const percentDone = ({ bytes, bytesDone, total, finished }: Job) =>
    Math.min(100, Math.round((bytes > 0 ? bytesDone / bytes : finished / Math.max(1, total)) * 100));

export const titleOf = ({ kind, subject, total }: Job): string => {
    if (kind === 'duplicate') return `Duplicating ${subject}`;
    if (kind === 'zip') return `Saving ${subject || countOf(total, 'package')}${subject.endsWith('.zip') ? '' : ' as ZIP'}`;
    return `${WORDS[kind].doing} ${filesOf(total)}`;
};

export const progressNote = (job: Job): string => {
    if (job.state === 'waiting') return 'Up next';
    if (job.state === 'stopping') return 'Stopping…';
    return `${job.finished.toLocaleString()} of ${filesOf(job.total)}`;
};

/** Empty until there is enough to judge by. */
export const timeLeft = ({ state, startedAt, bytes, bytesDone }: Job, now = Date.now()): string => {
    const spent = now - startedAt;
    if (state !== 'running' || spent < MIN_SAMPLE_MS || bytesDone === 0) return '';
    const seconds = ((spent / bytesDone) * (bytes - bytesDone)) / 1000;
    return seconds < MINUTE_S ? 'Less than a minute left' : `About ${Math.round(seconds / MINUTE_S)} min left`;
};

interface ResultChoices {
    continueJob: () => void;
    showWhich: () => void;
}

/** What an ended job says: the result first, then why, then the way out. */
export const resultOf = (job: Job, { continueJob, showWhich }: ResultChoices): Omit<ToastItem, 'id'> => {
    const { finished, total, failures, kind, subject } = job;
    const { done } = WORDS[kind];
    const [first] = failures;
    const notSwitched = kind === 'switch' ? ` ${subject} only switches when all of them have arrived.` : '';
    const soFar = isWhole(job) ? 'No file was saved.'
        : (finished > 0 ? `${finished.toLocaleString()} of ${filesOf(total)} ${wasOrWere(finished)} ${done}.`
        : `Nothing was ${done}.`) + notSwitched;
    const goOn = (label: string): ToastAction => ({ label, run: continueJob });

    if (job.isStopped) {
        return { type: 'info', message: 'Stopped', note: soFar, actions: isWhole(job) ? undefined : [goOn('Continue')] };
    }
    if (!first) {
        const message = kind === 'duplicate' ? `${subject} duplicated` : kind === 'zip' ? 'ZIP file saved' : `${filesOf(total)} ${done}`;
        const note = kind === 'zip' ? subject || countOf(total, 'package') : kind === 'duplicate' ? countOf(total, 'package') : undefined;
        return { type: 'success', message, note };
    }
    if (first.trouble === 'full') {
        const rest = isWhole(job) ? '' : ` The rest needs ${formatBytes(job.bytes - job.bytesDone, 1)}.`;
        return { type: 'error', message: 'No space left', note: soFar + rest, actions: [goOn(isWhole(job) ? 'Try again' : 'Continue')] };
    }
    if (first.trouble === 'offline') {
        return { type: 'error', message: 'The download was interrupted', note: `The source stopped answering. ${soFar}`, actions: [goOn('Continue')] };
    }
    const hasOneReason = failures.every(({ trouble }) => trouble === first.trouble);
    return {
        type: first.trouble === 'unlisted' && hasOneReason ? 'warning' : 'error',
        message: isWhole(job) ? 'The ZIP file was not saved' : `${failures.length.toLocaleString()} of ${filesOf(total)} ${wasOrWere(failures.length)} not ${done}`,
        note: (hasOneReason ? TROUBLES[first.trouble].note : 'Not all for the same reason.') + notSwitched,
        actions: [goOn('Try again'), { label: 'See which', run: showWhich }],
    };
};
