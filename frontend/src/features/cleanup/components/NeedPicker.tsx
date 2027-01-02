import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { countOf } from '../../../utils/countOf';
import { formatBytes } from '../../../utils/format';
import { Finding } from '../cleanupFindings';

export type Need = 'free' | 'needed';

export const findingsOf = (need: Need, online: Finding[]) => online.filter(finding => finding.isNeeded === (need === 'needed'));

interface NeedPickerProps {
    online: Finding[];
    need: Need;
    onChoose: (need: Need) => void;
}

/** Keeps packages that others depend on apart from those that nobody would miss. */
export const NeedPicker = ({ online, need, onChoose }: NeedPickerProps) => {
    const shown = findingsOf(need, online);
    const countIn = (group: Need) => findingsOf(group, online).length.toLocaleString();
    const options: { value: Need; label: string }[] = [
        { value: 'free', label: `Not needed (${countIn('free')})` },
        { value: 'needed', label: `Needed (${countIn('needed')})` },
    ];
    return (
        <div className="grid grid-cols-1 gap-2">
            <SegmentedControl ariaLabel="Which packages" isWide options={options} value={need} onChange={onChoose} />
            <p className="text-[13.5px] leading-5 text-soft">
                {need === 'free' ? 'Nothing you have depends on these' : 'Other packages or your own files depend on these'}: {countOf(shown.length, 'file')}, {formatBytes(shown.reduce((sum, { pkg }) => sum + pkg.size, 0), 1)}, biggest first.
            </p>
        </div>
    );
};
