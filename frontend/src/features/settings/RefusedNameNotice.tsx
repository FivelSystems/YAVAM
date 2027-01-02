import { useEffect } from 'react';
import { useScreenContext } from '../../context/ScreenContext';
import { useToasts } from '../../context/ToastContext';
import { ServerName } from './components/ServerName';
import { useRemoteAccess } from './hooks/useRemoteAccess';
import { useServerNames } from './hooks/useServerNames';
import { isLongName, ONLY_YOURS, REFUSED_LIMIT, shortName } from './serverNames';

const NOTICE_ID = 'refused-name';

/** Asks about names that devices used in vain, in one notification on any screen. Only for the computer that runs YAVAM. */
export const RefusedNameNotice = () => {
    const { state } = useRemoteAccess();
    const { allow, settle } = useServerNames();
    const { showToast, removeToast } = useToasts();
    const { setScreen, requestSetting } = useScreenContext();
    const waiting = state?.names.waiting ?? [];
    const about = waiting.join(' ');

    useEffect(() => {
        if (waiting.length === 0) {
            removeToast(NOTICE_ID);
            return;
        }
        const [name] = waiting;
        const isOne = waiting.length === 1;
        const ignore = () => settle(waiting, true);
        const showInSettings = () => {
            requestSetting({ section: 'web-server', title: 'Refused names' });
            setScreen('settings');
        };
        const count = waiting.length > REFUSED_LIMIT ? `More than ${REFUSED_LIMIT}` : waiting.length;
        showToast({
            id: NOTICE_ID,
            type: 'warning',
            message: isOne ? 'A device used an unknown name' : `${count} unknown names were refused`,
            note: isOne
                ? <>It was refused when it tried to open YAVAM as <span className="block my-1 px-3 py-1 rounded-xl bg-content/10"><ServerName name={shortName(name)} /></span> {ONLY_YOURS}</>
                : 'Devices tried to open YAVAM with them. Allow one only if you typed it yourself.',
            question: { about, ignore },
            actions: [
                { label: 'Ignore', run: ignore },
                isOne && !isLongName(name)
                    ? { label: 'Allow this name', run: () => allow(name) }
                    : { label: isOne ? 'See the whole name…' : 'Show names…', run: showInSettings },
            ],
        });
    }, [about]);

    return null;
};
