import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Slider } from '../../../components/ui/Slider';
import { useFilterContext } from '../../../context/FilterContext';
import { useIsPhone } from '../../../hooks/useIsPhone';
import { LayoutSettings } from '../../../hooks/useLayoutSettings';
import { withCurrent } from '../choices';
import { SettingRow, SettingSection } from '../components/SettingRow';

const PAGE_SIZES = [25, 50, 100, 200];

export const BrowsingSection = ({ layout }: { layout: LayoutSettings }) => {
    const { itemsPerPage, setItemsPerPage } = useFilterContext();
    const isPhone = useIsPhone();
    return (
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
    );
};
