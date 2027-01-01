import { useEffect, useState } from 'react';
import { Bug, Github } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { fetchWithAuth } from '../../../services/api';
import { openExternalLink } from '../../../services/external-links';
import { AppIcon } from '../../appearance/components/AppIcon';
import { SettingSection } from '../components/SettingRow';
import { UpdatesSection } from '../components/UpdatesSection';

const PROJECT_URL = 'https://github.com/FivelSystems/YAVAM';

/** The version of the host, for devices that cannot update it. */
const useHostVersion = (isHost: boolean) => {
    const [version, setVersion] = useState('');
    useEffect(() => {
        if (isHost) return;
        fetchWithAuth('/api/config')
            .then(response => (response.ok ? response.json() : Promise.reject(new Error(`config request failed: ${response.status}`))))
            .then(config => setVersion(config.version ?? ''))
            .catch(() => setVersion(''));
    }, [isHost]);
    return version;
};

export const AboutSection = ({ onShowWhatsNew }: { onShowWhatsNew: () => void }) => {
    // @ts-ignore
    const isHost = Boolean(window.go);
    const hostVersion = useHostVersion(isHost);
    return (
        <>
            {isHost && <UpdatesSection onShowWhatsNew={onShowWhatsNew} />}
            <SettingSection title="About">
                <div className="flex items-center gap-4">
                    <AppIcon alt="" className="w-16 h-16 shrink-0" />
                    <p className="text-sm text-soft"><b className="block font-display text-xl font-semibold text-content">YAVAM{hostVersion && ` ${hostVersion}`}</b>Yet Another VaM Addon Manager, by FivelSystems.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" icon={<Github size={16} />} onClick={() => openExternalLink(PROJECT_URL)}>Project page</Button>
                    <Button variant="secondary" icon={<Bug size={16} />} onClick={() => openExternalLink(`${PROJECT_URL}/issues/new`)}>Report a problem</Button>
                </div>
            </SettingSection>
        </>
    );
};
