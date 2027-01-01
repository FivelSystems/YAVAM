import { useState } from 'react';
import { Check, ChevronDown, Square } from 'lucide-react';
import clsx from 'clsx';
import { Button } from '../../components/ui/Button';
import { ToastBody, ToastItem } from '../../components/ui/Toast';
import { usePackageContext } from '../../context/PackageContext';
import { currentStep, describeScanStep, SCAN_STEPS, scanPercent } from '../../utils/scanProgress';

const DETAILS_KEY = 'scanDetailsOpen';

interface StepProps {
    name: string;
    number: number;
    state: 'past' | 'now' | 'next';
}

const Step = ({ name, number, state }: StepProps) => (
    <li aria-current={state === 'now' ? 'step' : undefined} className={clsx('flex items-center gap-2.5 font-display text-sm font-medium', { past: 'text-soft', now: 'text-content', next: 'text-muted' }[state])}>
        <span className={clsx('w-[22px] h-[22px] grid place-items-center rounded-full text-xs font-semibold', { past: 'bg-go text-status-ink', now: 'bg-accent text-accent-ink ring-4 ring-accent/25', next: 'bg-content/10' }[state])}>
            {state === 'past' ? <Check size={12} strokeWidth={3.5} /> : number}
        </span>
        {name}
    </li>
);

interface ScanToastBodyProps {
    toast: ToastItem;
    onRemove: (id: string) => void;
}

/** The running library scan. Closing it only hides it: the ring on the library button goes on. */
export const ScanToastBody = ({ toast, onRemove }: ScanToastBodyProps) => {
    const { scanStages, cancelScan } = usePackageContext();
    const [isOpen, setIsOpen] = useState(() => localStorage.getItem(DETAILS_KEY) === 'true');
    const step = currentStep(scanStages);
    const toggle = () => {
        localStorage.setItem(DETAILS_KEY, String(!isOpen));
        setIsOpen(!isOpen);
    };
    const label = isOpen ? 'Hide details' : 'Show details';

    return (
        <ToastBody
            toast={{ ...toast, note: describeScanStep(scanStages) }}
            percent={scanPercent(scanStages)}
            onRemove={onRemove}
            closeLabel="Hide. The scan goes on"
            controls={(
                <button onClick={toggle} aria-expanded={isOpen} aria-label={label} title={label} className="w-10 h-10 md:w-[30px] md:h-[30px] grid place-items-center rounded-full text-soft hover:text-content hover:bg-content/10">
                    <ChevronDown size={17} className={clsx('transition-transform duration-300 ease-spring', isOpen && 'rotate-180')} />
                </button>
            )}
        >
            {isOpen && (
                <div className="flex items-end gap-3 mt-2.5 ml-3.5 pr-1.5 pb-1">
                    <ol className="flex-1 grid gap-[7px]">
                        {SCAN_STEPS.map((name, index) => <Step key={name} name={name} number={index + 1} state={index < step ? 'past' : index === step ? 'now' : 'next'} />)}
                    </ol>
                    <Button size="sm" variant="secondary" className="max-md:h-[42px]" icon={<Square size={11} fill="currentColor" />} onClick={() => cancelScan()}>Stop</Button>
                </div>
            )}
        </ToastBody>
    );
};
