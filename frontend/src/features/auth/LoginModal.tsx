import { FormEvent, ReactNode, useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, LogIn } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SettingError } from '../settings/components/SettingRow';
import {
    login,
    pairWithCode,
    getAuthStatus,
    formatPairingCodeInput,
    isCompletePairingCode,
    AuthError,
    AuthStatus,
} from '../../services/auth';

const COOLDOWN_TICK_MS = 1000;
const FALLBACK_COOLDOWN_SECONDS = 30;

interface LoginModalProps {
    isOpen: boolean;
    onClose: (token?: string) => void;
    force?: boolean; // If true, cannot close
    message?: string;
}

const FORM_ID = 'sign-in-form';

type Proof = 'code' | 'password';
const PROOFS: { value: Proof; label: string }[] = [
    { value: 'code', label: 'Pairing code' },
    { value: 'password', label: 'Password' },
];

/** Sends what was typed. Too many attempts make the device wait. */
function useSignIn(onSignedIn: (token: string) => void) {
    const [isChecking, setIsChecking] = useState(false);
    const [error, setError] = useState('');
    const [waitSeconds, setWaitSeconds] = useState(0);
    const isWaiting = waitSeconds > 0;

    useEffect(() => {
        if (!isWaiting) return;
        const timer = setInterval(() => setWaitSeconds(seconds => Math.max(0, seconds - 1)), COOLDOWN_TICK_MS);
        return () => clearInterval(timer);
    }, [isWaiting]);

    const submit = async (action: () => Promise<string>) => {
        setIsChecking(true);
        setError('');
        try {
            onSignedIn(await action());
        } catch (failure) {
            setError(failure instanceof AuthError ? failure.message : 'Something went wrong. Please try again.');
            if (failure instanceof AuthError && failure.code === 'RATE_LIMIT') setWaitSeconds(failure.retryAfter ?? FALLBACK_COOLDOWN_SECONDS);
        } finally {
            setIsChecking(false);
        }
    };
    return { submit, isChecking, error, clearError: () => setError(''), waitSeconds, isWaiting };
}

interface FieldProps {
    value: string;
    onChange: (value: string) => void;
    disabled: boolean;
}

const CodeField = ({ value, onChange, disabled }: FieldProps) => (
    <div className="grid gap-2">
        <label htmlFor="pairing-code" className="font-semibold text-content">Code shown on your computer</label>
        <Input
            id="pairing-code"
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            maxLength={9}
            value={value}
            onChange={event => onChange(formatPairingCodeInput(event.target.value))}
            placeholder="XXXX-XXXX"
            className="h-14 text-center text-[22px] tracking-widest"
            autoFocus
            disabled={disabled}
        />
        <p className="text-muted">On your computer: Settings, Web server, Pair a device.</p>
    </div>
);

const PasswordField = ({ value, onChange, disabled }: FieldProps) => (
    <div className="grid gap-2">
        <label htmlFor="access-password" className="font-semibold text-content">Password</label>
        <Input id="access-password" type="password" autoComplete="current-password" value={value} onChange={event => onChange(event.target.value)} autoFocus disabled={disabled} />
        <p className="text-muted">On your computer it can be changed in Settings, Web server.</p>
    </div>
);

const PasswordUnavailableHint = () => {
    const { port } = window.location;
    return (
        <p className="text-muted">
            Password sign-in is turned off for other devices.
            {port && ` On the computer running YAVAM you can open http://localhost:${port} to sign in with the password.`}
        </p>
    );
};

export default function LoginModal({ isOpen, onClose, force = false, message }: LoginModalProps) {
    const navigate = useNavigate();
    const [status, setStatus] = useState<AuthStatus | null>(null);
    const [statusError, setStatusError] = useState('');
    const [picked, setPicked] = useState<Proof>('code');
    const [typed, setTyped] = useState('');
    const { submit, isChecking, error, clearError, waitSeconds, isWaiting } = useSignIn(token => {
        onClose(token); // Passed on, because the stored one may not be readable yet.
        navigate('/');
    });

    // One probe per open or manual retry; never polled.
    const loadStatus = useCallback(async () => {
        setStatus(null);
        setStatusError('');
        try {
            setStatus(await getAuthStatus());
        } catch (failure) {
            setStatusError(failure instanceof Error ? failure.message : 'Could not load the ways to sign in.');
        }
    }, []);

    useEffect(() => {
        if (!isOpen) return;
        setTyped('');
        void loadStatus();
    }, [isOpen, loadStatus]);

    const allowed = PROOFS.filter(({ value }) => (value === 'code' ? status?.pairingAvailable : status?.passwordLoginAllowed));
    const proof = allowed.some(({ value }) => value === picked) ? picked : allowed[0]?.value;
    const canSubmit = !isWaiting && (proof === 'code' ? isCompletePairingCode(typed) : Boolean(typed));
    const isReady = Boolean(status) && !status?.setupRequired && Boolean(proof);

    const change = (value: string) => {
        setTyped(value);
        clearError();
    };
    const pick = (value: Proof) => {
        setPicked(value);
        change('');
    };
    const send = (event: FormEvent) => {
        event.preventDefault();
        if (canSubmit && !isChecking) void submit(() => (proof === 'code' ? pairWithCode(typed) : login(typed)));
    };

    const field: FieldProps = { value: typed, onChange: change, disabled: isChecking || isWaiting };
    const renderBody = (): ReactNode => {
        if (statusError) return <><p className="font-semibold text-content">YAVAM does not answer</p><p>{statusError}</p></>;
        if (!status) return <Loader2 aria-label="Loading the ways to sign in" className="mx-auto my-6 animate-spin" />;
        if (status.setupRequired) return <><p className="font-semibold text-content">Setup required</p><p>A password must be set on the computer that runs YAVAM first.</p></>;
        return (
            <form id={FORM_ID} onSubmit={send} className="grid grid-cols-1 gap-4">
                {allowed.length > 1 && proof && <SegmentedControl ariaLabel="How to sign in" options={allowed} value={proof} onChange={pick} isWide />}
                {proof === 'code' && <CodeField {...field} />}
                {proof === 'password' && <PasswordField {...field} />}
                {error && <SettingError>{error}</SettingError>}
                {!status.passwordLoginAllowed && <PasswordUnavailableHint />}
            </form>
        );
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={() => { if (!force) onClose(); }}
            showCloseButton={!force}
            title={message ? 'Please sign in again' : 'Sign in to YAVAM'}
            Icon={LogIn}
            footer={isReady
                ? <Button type="submit" form={FORM_ID} disabled={!canSubmit} loading={isChecking}>{isWaiting ? `Try again in ${waitSeconds}s` : message ? 'Continue' : 'Sign in'}</Button>
                : (statusError || status) && <Button variant="secondary" onClick={loadStatus}>Try again</Button>}
        >
            <div className="grid grid-cols-1 gap-4 text-sm text-soft">
                {message && <p>{message}</p>}
                {renderBody()}
            </div>
        </Modal>
    );
}
