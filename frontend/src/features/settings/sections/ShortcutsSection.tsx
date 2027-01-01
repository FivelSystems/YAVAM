import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { RotateCcw } from 'lucide-react';
import { DEFAULT_KEYBINDS } from '../../../config/defaultKeybinds';
import { useKeybind } from '../../../context/KeybindContext';
import { isSameKeys, keysFromEvent, showKeys } from '../../../services/keybinds/keys';
import { KeybindDefinition } from '../../../services/keybinds/types';
import { SettingRow, SettingSection } from '../components/SettingRow';

const GROUPS: { title: string; categories: KeybindDefinition['category'][] }[] = [
    { title: 'Packages', categories: ['actions'] },
    { title: 'Moving around', categories: ['navigation'] },
    { title: 'The app', categories: ['general', 'privacy'] },
];

const isChanged = ({ id, defaultKeys }: KeybindDefinition) => {
    const original = DEFAULT_KEYBINDS.find(definition => definition.id === id);
    return Boolean(original) && !isSameKeys(original!.defaultKeys, defaultKeys);
};

export const ShortcutsSection = () => {
    const { definitions, rebind, reset } = useKeybind();
    const [recordingId, setRecordingId] = useState<string | null>(null);
    const [conflict, setConflict] = useState('');

    const record = (id: string | null) => {
        setConflict('');
        setRecordingId(id);
    };

    useEffect(() => {
        if (!recordingId) return;
        const onKeyDown = (e: KeyboardEvent) => {
            e.preventDefault();
            e.stopPropagation();
            if (e.key === 'Escape') return record(null);
            const keys = keysFromEvent(e);
            if (!keys) return;
            const owner = definitions.find(({ id, defaultKeys }) => id !== recordingId && isSameKeys(defaultKeys, keys));
            if (owner) return setConflict(`${showKeys(keys)} is already used for “${owner.label}”. Press another one.`);
            rebind(recordingId, keys);
            record(null);
        };
        window.addEventListener('keydown', onKeyDown, { capture: true });
        return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
    }, [recordingId, definitions, rebind]);

    return (
        <>
            {GROUPS.map(({ title, categories }) => (
                <SettingSection key={title} title={title}>
                    {definitions.filter(({ category, hidden }) => !hidden && categories.includes(category)).map(definition => {
                        const { id, label, defaultKeys } = definition;
                        const isRecording = recordingId === id;
                        return (
                            <SettingRow key={id} title={label} note={isRecording && conflict ? <span role="alert" className="font-semibold text-danger">{conflict}</span> : undefined}>
                                {isChanged(definition) && (
                                    <button onClick={() => reset(id)} aria-label={`Reset ${label}`} title="Back to the original" className="w-10 h-10 grid place-items-center rounded-full text-soft hover:text-content hover:bg-content/10"><RotateCcw size={15} /></button>
                                )}
                                <button
                                    onClick={() => record(isRecording ? null : id)}
                                    onBlur={() => { if (isRecording) record(null); }}
                                    aria-label={isRecording ? `Press the keys for ${label}` : `Change ${label}, now ${showKeys(defaultKeys) || 'none'}`}
                                    className={clsx(
                                        'min-w-[92px] h-10 px-4 rounded-xl bg-raised font-display text-[13px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-content',
                                        isRecording ? 'text-accent-text ring-2 ring-inset ring-accent' : 'text-content hover:brightness-110',
                                    )}
                                >
                                    {isRecording ? 'Press the keys…' : showKeys(defaultKeys) || 'None'}
                                </button>
                            </SettingRow>
                        );
                    })}
                </SettingSection>
            ))}
        </>
    );
};
