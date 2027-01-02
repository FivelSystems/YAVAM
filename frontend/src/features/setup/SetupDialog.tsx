import { FormEvent, useState } from 'react';
import { Library, LucideIcon, MonitorSmartphone, Sparkles } from 'lucide-react';
import clsx from 'clsx';
import { Button } from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { Toggle } from '../../components/ui/Toggle';
import { ThemePicker } from '../appearance/components/ThemePicker';
import { FolderField } from '../library-manager/dialogs/FolderField';
import { useFolderChoice } from '../library-manager/dialogs/useFolderChoice';
import { NewPasswordFields } from '../settings/components/NewPasswordFields';
import { SettingError } from '../settings/components/SettingRow';
import { useSetup } from './useSetup';

const FORM_ID = 'setup-form';
const STEPS: { title: string; Icon: LucideIcon }[] = [
    { title: 'Welcome to YAVAM', Icon: Library },
    { title: 'Make it yours', Icon: Sparkles },
    { title: 'Use it from other devices?', Icon: MonitorSmartphone },
];
const LAST_STEP = STEPS.length - 1;

const Progress = ({ step }: { step: number }) => (
    <div role="img" aria-label={`Step ${step + 1} of ${STEPS.length}`} className="flex gap-1.5">
        {STEPS.map(({ title }, index) => <i key={title} className={clsx('flex-1 h-[5px] rounded-sm transition-colors', index <= step ? 'bg-accent' : 'bg-raised')} />)}
    </div>
);

/** The first start: where the packages are, which theme, and whether other devices may connect. */
export const SetupDialog = () => {
    const { finish, error, isSaving } = useSetup();
    const [step, setStep] = useState(0);
    const choice = useFolderChoice();
    const { folder, isReady, isKnown } = choice;
    const [usesServer, setUsesServer] = useState(false);
    const [password, setPassword] = useState('');
    const isFolderUnfit = folder !== '' && !isReady && !isKnown;
    const isBlocked = isFolderUnfit || (step === LAST_STEP && usesServer && !password);

    const next = (event: FormEvent) => {
        event.preventDefault();
        if (isBlocked || isSaving) return;
        if (step < LAST_STEP) setStep(step + 1);
        else void finish({ choice, password: usesServer ? password : '' });
    };
    const skip = () => {
        if (!isSaving) void finish({ password: '' });
    };
    const back = () => {
        setStep(step - 1);
        setPassword('');
    };
    const switchServer = (isOn: boolean) => {
        setUsesServer(isOn);
        setPassword('');
    };

    return (
        <Modal
            isOpen
            onClose={skip}
            isPersistent
            showCloseButton={!isSaving}
            size="lg"
            title={STEPS[step].title}
            Icon={STEPS[step].Icon}
            footer={
                <>
                    {step > 0 && <Button variant="secondary" onClick={back} disabled={isSaving}>Back</Button>}
                    <Button type="submit" form={FORM_ID} disabled={isBlocked} loading={isSaving}>{step === LAST_STEP ? 'Finish' : step === 0 && !folder ? 'Skip for now' : 'Next'}</Button>
                </>
            }
        >
            <form id={FORM_ID} onSubmit={next} className="grid grid-cols-1 gap-4 text-sm text-soft">
                <Progress step={step} />
                {step === 0 && (
                    <>
                        <p>Where do you keep your packages? YAVAM reads this folder and only changes files when you ask it to.</p>
                        <FolderField choice={choice} placeholder="Choose the folder with your .var files" offersOwnFiles />
                    </>
                )}
                {step === 1 && (
                    <>
                        <p>Pick a theme. You can change it at any time in Settings.</p>
                        <ThemePicker isShort />
                    </>
                )}
                {step === LAST_STEP && (
                    <>
                        <p>YAVAM can run a small web server, so another computer, a tablet or a phone can open your library in its browser.</p>
                        <Toggle label="Run the web server for devices on my network" checked={usesServer} onChange={switchServer} />
                        {usesServer ? (
                            <>
                                <p>Choose a password. Other devices need it, or a pairing code, to get in.</p>
                                <NewPasswordFields onChange={setPassword} />
                            </>
                        ) : <p className="text-muted">Nothing can connect while it is off. You can do it later in Settings.</p>}
                    </>
                )}
                {error && <SettingError>{error}</SettingError>}
            </form>
        </Modal>
    );
};
