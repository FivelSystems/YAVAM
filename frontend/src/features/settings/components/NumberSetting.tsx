import { useEffect, useState } from 'react';
import { Input } from '../../../components/ui/Input';
import { SettingRow } from './SettingRow';

interface NumberSettingProps {
    title: string;
    note: string;
    value: number;
    min: number;
    max: number;
    unit?: string;
    disabled?: boolean;
    onSave: (value: number) => Promise<boolean>;
}

/** Saves when the field is left or Enter is pressed, so a half-typed number is never applied. */
export const NumberSetting = ({ title, note, value, min, max, unit, disabled, onSave }: NumberSettingProps) => {
    const [draft, setDraft] = useState(String(value));
    useEffect(() => setDraft(String(value)), [value]);

    const next = Number(draft);
    const isValid = draft.trim() !== '' && Number.isInteger(next) && next >= min && next <= max;

    const finish = async () => {
        if (!isValid) return setDraft(String(value));
        if (next !== value && !await onSave(next)) setDraft(String(value));
    };

    return (
        <SettingRow title={title} note={isValid ? note : <span role="alert" className="font-semibold text-danger">Enter a number from {min} to {max}.</span>}>
            <Input
                type="number" min={min} max={max} aria-label={title} aria-invalid={!isValid} rightLabel={unit} disabled={disabled}
                value={draft}
                onChange={event => setDraft(event.target.value)}
                onBlur={finish}
                onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
                className="!w-28 text-center font-mono"
            />
        </SettingRow>
    );
};
