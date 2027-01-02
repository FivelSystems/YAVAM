import { useEffect, useRef } from 'react';
import { Button } from '../../../components/ui/Button';
import { useInViewport } from '../../../hooks/useInViewport';
import { useServerNames } from '../hooks/useServerNames';
import { ONLY_YOURS, REFUSED_LIMIT } from '../serverNames';
import { ServerName } from './ServerName';
import { SettingWarning } from './SettingRow';

interface RefusedNamesProps {
    names: string[];
    /** The ones a notification still asks about. Seeing them here answers it. */
    waiting: string[];
}

/** The last names that devices used in vain. */
export const RefusedNames = ({ names, waiting }: RefusedNamesProps) => {
    const { allow, settle } = useServerNames();
    const box = useRef<HTMLDivElement>(null);
    const isSeen = useInViewport(box, waiting.length > 0);
    useEffect(() => { if (isSeen && waiting.length > 0) settle(waiting, false); }, [isSeen, waiting.join(' ')]);

    const shown = names.slice(0, REFUSED_LIMIT);
    const isOne = shown.length === 1;
    return (
        <div ref={box} tabIndex={-1} data-setting="Refused names" className="rounded-2xl focus:outline-none data-[found]:ring-4 data-[found]:ring-accent/30">
            <SettingWarning>
                <p className="font-semibold">{isOne ? 'A device was refused because it used this name' : 'Devices were refused because they used these names'}</p>
                <p>{isOne ? ONLY_YOURS : 'Allow one only if you typed it yourself.'}</p>
                <ul aria-label="Refused names" className="grid grid-cols-1 gap-1.5 mt-2.5">
                    {shown.map(name => (
                        <li key={name} className="flex items-center gap-3">
                            <span className="flex-1 min-w-0"><ServerName name={name} /></span>
                            <Button size="sm" variant="secondary" aria-label={`Allow ${name}`} onClick={() => allow(name)}>Allow</Button>
                        </li>
                    ))}
                </ul>
                {names.length >= REFUSED_LIMIT && <p className="mt-2">Only the last {REFUSED_LIMIT} are listed. If yours is missing, open YAVAM on your device again.</p>}
            </SettingWarning>
        </div>
    );
};
