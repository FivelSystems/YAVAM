import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Slider } from '../../../components/ui/Slider';
import { useFilterContext } from '../../../context/FilterContext';
import { useKeybind } from '../../../context/KeybindContext';
import { useToasts } from '../../../context/ToastContext';
import { useIsPhone } from '../../../hooks/useIsPhone';
import { LayoutSettings } from '../../../hooks/useLayoutSettings';
import { useMenuNames } from '../../../hooks/useMenuNames';
import { showKeys } from '../../../services/keybinds/keys';
import { SettingRow, SettingSection, SettingToggle } from '../components/SettingRow';

const PAGE_SIZES = [25, 50, 100, 200];
const NOTIFICATION_LIMITS = [1, 3, 5];

/** Keeps a number chosen in an earlier version selectable. */
const withCurrent = (choices: number[], current: number) =>
    [...new Set([...choices, current])].sort((a, b) => a - b).map(choice => ({ value: String(choice), label: String(choice) }));

export const BrowsingSection = ({ layout }: { layout: LayoutSettings }) => {
    const { itemsPerPage, setItemsPerPage } = useFilterContext();
    const { maxToasts, setMaxToasts } = useToasts();
    const { hasNames, setHasNames } = useMenuNames();
    const { definitions } = useKeybind();
    const isPhone = useIsPhone();
    // @ts-ignore
    const isHost = Boolean(window.go);
    const foldKeys = definitions.find(({ id }) => id === 'toggle_menu_names')?.defaultKeys ?? [];
    const foldHint = isPhone ? ' You can also swipe the menu up or down.' : foldKeys.length ? ` You can also press ${showKeys(foldKeys)}.` : '';

    return (
        <>
            <SettingSection title="Browsing packages">
                <SettingRow title="Packages per page" isWideOnPhones>
                    <SegmentedControl ariaLabel="Packages per page" options={withCurrent(PAGE_SIZES, itemsPerPage)} value={String(itemsPerPage)} onChange={size => setItemsPerPage(Number(size))} />
                </SettingRow>
                {!isPhone && (
                    <SettingRow title="Image size" note="In the grid. Also in the toolbar of wide windows.">
                        <Slider className="w-60" ariaLabel="Image size" min={100} max={300} step={10} value={layout.gridSize} onChange={layout.setGridSize} label={`${layout.gridSize} px`} />
                    </SettingRow>
                )}
            </SettingSection>
            <SettingSection title="The app">
                <SettingToggle title="Names in the menu" note={`Off shows icons only.${foldHint}`} checked={hasNames} onChange={setHasNames} />
                <SettingRow title="Notifications at once" note="Running work always shows." isWideOnPhones>
                    <SegmentedControl ariaLabel="Notifications at once" options={withCurrent(NOTIFICATION_LIMITS, maxToasts)} value={String(maxToasts)} onChange={limit => setMaxToasts(Number(limit))} />
                </SettingRow>
                {isHost && <SettingToggle title="Keep running when I close the window" note="YAVAM stays in the system tray, so the web server stays on for other devices." checked={layout.minimizeOnClose} onChange={layout.setMinimizeOnClose} />}
            </SettingSection>
        </>
    );
};
