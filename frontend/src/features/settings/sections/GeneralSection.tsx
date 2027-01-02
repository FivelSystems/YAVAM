import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { useToasts } from '../../../context/ToastContext';
import { LayoutSettings } from '../../../hooks/useLayoutSettings';
import { withCurrent } from '../choices';
import { SettingRow, SettingSection, SettingToggle } from '../components/SettingRow';

const NOTIFICATION_LIMITS = [1, 3, 5];

export const GeneralSection = ({ layout }: { layout: LayoutSettings }) => {
    const { maxToasts, setMaxToasts } = useToasts();
    // @ts-ignore
    const isHost = Boolean(window.go);
    return (
        <>
            {isHost && (
                <SettingSection title="Closing">
                    <SettingToggle title="Keep YAVAM in the tray when I close it" note="The window hides next to the clock. The web server stays on for other devices." checked={layout.minimizeOnClose} onChange={layout.setMinimizeOnClose} />
                </SettingSection>
            )}
            <SettingSection title="Notifications">
                <SettingRow title="Notifications at once" note="Running work always shows." isWideOnPhones>
                    <SegmentedControl ariaLabel="Notifications at once" options={withCurrent(NOTIFICATION_LIMITS, maxToasts)} value={String(maxToasts)} onChange={limit => setMaxToasts(Number(limit))} />
                </SettingRow>
            </SettingSection>
        </>
    );
};
