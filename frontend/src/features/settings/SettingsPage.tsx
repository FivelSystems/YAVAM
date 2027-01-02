import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { AppWindow, EyeOff, HardDrive, Info, Keyboard, Library, LucideIcon, MonitorSmartphone, Palette, SlidersHorizontal } from 'lucide-react';
import { useKeybind } from '../../context/KeybindContext';
import { SettingPlace, useScreenContext } from '../../context/ScreenContext';
import { useServerContext } from '../../context/ServerContext';
import { useIsPhone } from '../../hooks/useIsPhone';
import { LayoutSettings } from '../../hooks/useLayoutSettings';
import { PrivacySettings } from '../../hooks/usePrivacySettings';
import { SettingsResults, SettingsSearch } from './components/SettingsSearch';
import { useFoundSetting } from './hooks/useFoundSetting';
import { AboutSection } from './sections/AboutSection';
import { AppearanceSection } from './sections/AppearanceSection';
import { BrowsingSection } from './sections/BrowsingSection';
import { DataSection } from './sections/DataSection';
import { GeneralSection } from './sections/GeneralSection';
import { LibrariesSection } from './sections/LibrariesSection';
import { PrivacySection } from './sections/PrivacySection';
import { ShortcutsSection } from './sections/ShortcutsSection';
import { WebServerSection } from './sections/WebServerSection';
import { findSettings, settingEntries } from './settingsIndex';

interface SettingsPageProps {
    layout: LayoutSettings;
    privacy: PrivacySettings;
    onShowWhatsNew: () => void;
}

interface Section {
    id: string;
    label: string;
    Icon: LucideIcon;
    /** Belongs to the computer that runs YAVAM, so other devices do not see it. */
    isHostOnly?: boolean;
    render: (props: SettingsPageProps, foundTitle: string | null) => JSX.Element;
}

const SECTIONS: Section[] = [
    { id: 'general', label: 'General', Icon: AppWindow, render: ({ layout }) => <GeneralSection layout={layout} /> },
    { id: 'appearance', label: 'Appearance', Icon: Palette, render: () => <AppearanceSection /> },
    { id: 'browsing', label: 'Browsing', Icon: SlidersHorizontal, render: ({ layout }) => <BrowsingSection layout={layout} /> },
    { id: 'privacy', label: 'Privacy', Icon: EyeOff, render: ({ privacy }) => <PrivacySection privacy={privacy} /> },
    { id: 'libraries', label: 'Libraries', Icon: Library, isHostOnly: true, render: () => <LibrariesSection /> },
    { id: 'web-server', label: 'Web server', Icon: MonitorSmartphone, isHostOnly: true, render: ({ privacy }, foundTitle) => <WebServerSection privacy={privacy} showsAdvanced={foundTitle === 'Port'} /> },
    { id: 'data', label: 'Your data', Icon: HardDrive, isHostOnly: true, render: () => <DataSection /> },
    { id: 'shortcuts', label: 'Shortcuts', Icon: Keyboard, isHostOnly: true, render: () => <ShortcutsSection /> },
    { id: 'about', label: 'Updates and about', Icon: Info, render: ({ onShowWhatsNew }) => <AboutSection onShowWhatsNew={onShowWhatsNew} /> },
];

const LAST_SECTION_KEY = 'settingsSection';
const labelOf = (id: string) => SECTIONS.find(section => section.id === id)?.label ?? '';

/** Every setting, one section at a time. Changes apply at once. */
export const SettingsPage = (props: SettingsPageProps) => {
    // @ts-ignore
    const isHost = Boolean(window.go);
    const sections = SECTIONS.filter(section => isHost || !section.isHostOnly);
    const [openId, setOpenId] = useState(() => sessionStorage.getItem(LAST_SECTION_KEY));
    const open = sections.find(({ id }) => id === openId) ?? sections[0];
    const body = useRef<HTMLDivElement>(null);

    const { definitions } = useKeybind();
    const { isRunning } = useServerContext();
    const isPhone = useIsPhone();
    const [query, setQuery] = useState('');
    const isSearching = query.trim() !== '';
    const [foundTitle, setFoundTitle] = useState<string | null>(null);
    const found = isSearching ? findSettings(query, settingEntries({ isHost, isPhone, isServerRunning: isRunning, shortcuts: definitions }), labelOf) : [];

    useEffect(() => { if (body.current) body.current.scrollTop = 0; }, [open.id, isSearching]);
    useFoundSetting(body, foundTitle, () => setFoundTitle(null));

    const choose = (id: string) => {
        sessionStorage.setItem(LAST_SECTION_KEY, id);
        setOpenId(id);
        setQuery('');
        setFoundTitle(null);
    };
    const pick = ({ section, title }: SettingPlace) => {
        choose(section);
        setFoundTitle(title);
    };
    const { requestedSetting, requestSetting } = useScreenContext();
    useEffect(() => {
        if (!requestedSetting) return;
        pick(requestedSetting);
        requestSetting(null);
    }, [requestedSetting]);

    return (
        <main aria-label="Settings" className="flex-1 min-h-0 flex flex-col px-3 md:px-6">
            <header className="shrink-0 flex items-center gap-4 lg:gap-9 py-2.5 md:py-3">
                <h1 className="shrink-0 lg:w-[210px] text-2xl md:text-[30px] leading-9 font-semibold text-content">Settings</h1>
                <SettingsSearch value={query} onChange={setQuery} onSubmit={() => { if (found[0]) pick(found[0]); }} />
            </header>
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3.5 lg:gap-9">
                <nav aria-label="Settings sections" className="shrink-0 flex lg:flex-col gap-0.5 lg:w-[210px] overflow-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {sections.map(({ id, label, Icon }) => (
                        <button
                            key={id}
                            onClick={() => choose(id)}
                            aria-current={(!isSearching && id === open.id) || undefined}
                            className={clsx(
                                'shrink-0 flex items-center gap-3 h-11 px-4 rounded-xl font-display text-[15px] font-medium whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-content',
                                !isSearching && id === open.id ? 'bg-content text-inverse font-semibold' : 'text-soft hover:text-content hover:bg-content/10',
                            )}
                        >
                            <Icon size={18} className="shrink-0" />{label}
                        </button>
                    ))}
                </nav>
                <div ref={body} className="flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar px-1 lg:pr-6 pt-1.5">
                    {isSearching ? <SettingsResults query={query} found={found} sections={SECTIONS} onPick={pick} /> : open.render(props, foundTitle)}
                </div>
            </div>
        </main>
    );
};
