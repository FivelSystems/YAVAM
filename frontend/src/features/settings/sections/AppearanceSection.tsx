import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Corners, Motion } from '../../appearance/appearance';
import { useAppearance } from '../../appearance/AppearanceContext';
import { ThemeEditor } from '../../appearance/components/ThemeEditor';
import { ThemePicker } from '../../appearance/components/ThemePicker';
import { MenuNamesSetting } from '../components/MenuNamesSetting';
import { SettingRow, SettingSection } from '../components/SettingRow';

const CORNER_OPTIONS: { value: Corners; label: string }[] = [
    { value: 'sharp', label: 'Sharp' },
    { value: 'soft', label: 'Normal' },
    { value: 'round', label: 'Round' },
];
const MOTION_OPTIONS: { value: Motion; label: string }[] = [
    { value: 'full', label: 'Playful' },
    { value: 'calm', label: 'Calm' },
    { value: 'off', label: 'None' },
];

export const AppearanceSection = () => {
    const { appearance, update } = useAppearance();
    return (
        <>
            <SettingSection title="Theme" note="Saved on this device only."><ThemePicker /></SettingSection>
            <SettingSection title="Make it yours"><ThemeEditor /></SettingSection>
            <SettingSection title="Menu"><MenuNamesSetting /></SettingSection>
            <SettingSection title="Shape and movement">
                <SettingRow title="Corners" isWideOnPhones>
                    <SegmentedControl ariaLabel="Corners" options={CORNER_OPTIONS} value={appearance.corners} onChange={corners => update({ corners })} />
                </SettingRow>
                <SettingRow title="Movement" note="If your system asks for less movement, YAVAM follows it." isWideOnPhones>
                    <SegmentedControl ariaLabel="Movement" options={MOTION_OPTIONS} value={appearance.motion} onChange={motion => update({ motion })} />
                </SettingRow>
            </SettingSection>
        </>
    );
};
