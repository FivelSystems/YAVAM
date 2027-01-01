import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Corners, Motion } from '../../appearance/appearance';
import { useAppearance } from '../../appearance/AppearanceContext';
import { ThemeEditor } from '../../appearance/components/ThemeEditor';
import { ThemePicker } from '../../appearance/components/ThemePicker';
import { SettingGroup } from '../components/SettingGroup';
import { SettingItem } from '../components/SettingItem';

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

const AppearanceTab = () => {
    const { appearance, update } = useAppearance();
    return (
        <div className="space-y-6">
            <div>
                <h4 className="text-lg font-medium text-content mb-1">Appearance</h4>
                <p className="text-sm text-muted">Saved on this device only.</p>
            </div>
            <SettingGroup title="Theme"><ThemePicker /></SettingGroup>
            <SettingGroup title="Make it yours"><div className="p-2"><ThemeEditor /></div></SettingGroup>
            <SettingGroup title="Shape and movement">
                <SettingItem title="Corners">
                    <SegmentedControl ariaLabel="Corners" options={CORNER_OPTIONS} value={appearance.corners} onChange={corners => update({ corners })} />
                </SettingItem>
                <SettingItem title="Movement" tooltip="If your system asks for less movement, YAVAM follows it.">
                    <SegmentedControl ariaLabel="Movement" options={MOTION_OPTIONS} value={appearance.motion} onChange={motion => update({ motion })} />
                </SettingItem>
            </SettingGroup>
        </div>
    );
};

export default AppearanceTab;
