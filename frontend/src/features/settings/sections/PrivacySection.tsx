import { Slider } from '../../../components/ui/Slider';
import { useKeybind } from '../../../context/KeybindContext';
import { useIsPhone } from '../../../hooks/useIsPhone';
import { PrivacySettings } from '../../../hooks/usePrivacySettings';
import { showKeys } from '../../../services/keybinds/keys';
import { AppIcon } from '../../appearance/components/AppIcon';
import { isHost } from '../../../services/host';
import { useDiscover } from '../../discover/DiscoverContext';
import { SettingRow, SettingSection, SettingToggle } from '../components/SettingRow';

const MAX_BLUR_PX = 20;

export const PrivacySection = ({ privacy }: { privacy: PrivacySettings }) => {
    const { definitions } = useKeybind();
    const isPhone = useIsPhone();
    const keys = definitions.find(({ id }) => id === 'toggle_privacy')?.defaultKeys ?? [];
    const shortcutHint = !isPhone && keys.length ? ` Press ${showKeys(keys)} anywhere to switch it.` : '';
    const { isOnline, switchOnline } = useDiscover();
    return (
        <>
        <SettingSection title="Private mode" note="For screenshots, streaming, or when someone is looking.">
            <SettingToggle title="Hide what is on screen" note={`Blurs every image, only on this device.${shortcutHint}`} checked={privacy.censorThumbnails} onChange={privacy.setCensorThumbnails} />
            <SettingRow title="Blur" note="How strongly images are blurred." isWideOnPhones>
                <Slider className="md:w-60" ariaLabel="Blur" min={1} max={MAX_BLUR_PX} value={privacy.blurAmount} onChange={privacy.setBlurAmount} label={`${privacy.blurAmount} px`} />
                <span className="!flex-none w-14 h-14 rounded-lg overflow-hidden bg-canvas" title="Preview">
                    <AppIcon alt="Preview of the blur" className="w-full h-full object-cover p-1" style={{ filter: `blur(${privacy.blurAmount}px)` }} />
                </span>
            </SettingRow>
            <SettingToggle title="Hide package names too" note="While private mode is on." checked={privacy.hidePackageNames} onChange={privacy.setHidePackageNames} />
            <SettingToggle title="Hide creator names too" note="While private mode is on." checked={privacy.hideCreatorNames} onChange={privacy.setHideCreatorNames} />
        </SettingSection>
        {isHost() && (
            <SettingSection title="Online">
                <SettingToggle
                    title="Look for packages online"
                    note="For Discover, missing dependencies, Cleanup and the “Taken down” label. The VaM Hub sees what you search for and the names of packages YAVAM looks up. About once a day those are the packages in your libraries that it lists itself. Your other devices can use it while it is on."
                    checked={isOnline === true}
                    onChange={next => void switchOnline(next)}
                />
            </SettingSection>
        )}
        </>
    );
};
