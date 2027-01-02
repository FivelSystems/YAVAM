import { ReactNode, useState } from 'react';
import clsx from 'clsx';
import { Ban, Download, KeyRound, Link2, LogIn, LucideIcon, Moon, Power, ShieldCheck, Trash2, Unplug, PackagePlus } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { PrivacySettings } from '../../../hooks/usePrivacySettings';
import { shownFileName } from '../../../utils/shownName';
import { ActivityEntry, ActivityKind, useServerActivity } from '../hooks/useServerActivity';
import { SettingPanel } from './SettingRow';

const SHORT_LENGTH = 6;
const DAYS_WITH_A_NAME = 7;

const ICONS: Record<ActivityKind, LucideIcon> = {
    paired: Link2, 'signed-in': LogIn, disconnected: Unplug, 'wrong-password': KeyRound, 'wrong-code': KeyRound, refused: Ban, enabled: Power, disabled: Moon, deleted: Trash2, installed: PackagePlus, downloaded: Download,
};
const ALERTS: ActivityKind[] = ['wrong-password', 'wrong-code', 'refused'];

const dayOf = (at: string) => {
    const date = new Date(at);
    const midnight = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
    const daysAgo = Math.round((midnight(new Date()) - midnight(date)) / 86_400_000);
    if (daysAgo === 0) return 'Today';
    if (daysAgo === 1) return 'Yesterday';
    return date.toLocaleDateString('en', daysAgo > 0 && daysAgo < DAYS_WITH_A_NAME ? { weekday: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' });
};

const Name = ({ children }: { children: ReactNode }) => <b className="font-semibold text-content">{children}</b>;

const Sentence = ({ entry, privacy }: { entry: ActivityEntry; privacy: PrivacySettings }) => {
    const { kind, device, address, times } = entry;
    const who = <Name>{device || address || 'Unknown device'}</Name>;
    // A name is easy to fake, so getting in, or trying to, also shows where from.
    const newcomer = <>{who}{device && address && ` at ${address}`}</>;
    switch (kind) {
        case 'paired': return <>{newcomer} was paired</>;
        case 'signed-in': return <>{newcomer} signed in</>;
        case 'disconnected': return <>You disconnected {who}</>;
        case 'wrong-password': return <>Wrong password from {newcomer}</>;
        case 'wrong-code': return <>Wrong code from {newcomer}</>;
        case 'refused': return <>Refused a connection from {newcomer}</>;
        default: return <>{who} {kind} {times > 1 ? `${times} packages` : <Name>{shownFileName(entry.package ?? '', privacy)}</Name>}</>;
    }
};

const ActivityRow = ({ entry, privacy }: { entry: ActivityEntry; privacy: PrivacySettings }) => {
    const Icon = ICONS[entry.kind];
    const isAlert = ALERTS.includes(entry.kind);
    const countsRepeats = entry.times > 1 && !entry.package;
    return (
        <li className={clsx('flex items-start gap-3 px-2.5 py-2 rounded-xl text-sm leading-5', isAlert ? 'bg-warning/15 text-content font-semibold' : 'text-soft')}>
            <time dateTime={entry.at} className="shrink-0 min-w-10 tabular-nums">{new Date(entry.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
            <Icon size={17} aria-hidden className={clsx('shrink-0 mt-px', isAlert && 'text-warning')} />
            <span className="min-w-0 [overflow-wrap:anywhere]">
                <Sentence entry={entry} privacy={privacy} />
                {countsRepeats && <span className="whitespace-nowrap"> ({entry.times} times)</span>}
            </span>
        </li>
    );
};

/** What other devices did, in plain words. Technical messages stay in the log file. */
export const ActivityList = ({ privacy }: { privacy: PrivacySettings }) => {
    const entries = useServerActivity();
    const [showsAll, setShowsAll] = useState(false);
    if (!entries) return null;

    if (entries.length === 0) {
        return (
            <SettingPanel>
                <ShieldCheck size={20} className="shrink-0 text-soft" />
                <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-content">Nothing yet</p>
                    <p className="text-[13px] text-soft">Devices that connect or get refused show up here, and the packages they change.</p>
                </div>
            </SettingPanel>
        );
    }

    const shown = showsAll ? entries : entries.slice(0, SHORT_LENGTH);
    const days = [...new Set(shown.map(({ at }) => dayOf(at)))];
    return (
        <>
            {days.map(day => (
                <div key={day}>
                    <h3 className="mb-1.5 ml-3.5 text-[13px] font-semibold text-soft">{day}</h3>
                    <ol aria-label={day} className="grid gap-0.5 p-1.5 rounded-2xl bg-surface">
                        {shown.filter(({ at }) => dayOf(at) === day).map(entry => <ActivityRow key={`${entry.at} ${entry.kind} ${entry.address}`} entry={entry} privacy={privacy} />)}
                    </ol>
                </div>
            ))}
            {entries.length > SHORT_LENGTH && (
                <div><Button variant="ghost" aria-expanded={showsAll} onClick={() => setShowsAll(!showsAll)}>{showsAll ? 'Show less' : `Show all ${entries.length}`}</Button></div>
            )}
        </>
    );
};
