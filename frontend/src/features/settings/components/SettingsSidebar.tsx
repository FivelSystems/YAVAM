import clsx from 'clsx';
import { AppWindow, Palette, Shield, Network, FolderLock, Info, Keyboard } from 'lucide-react';
import { SettingsTab } from '../SettingsDialog';

interface SettingsSidebarProps {
    activeTab: SettingsTab | null;
    setActiveTab: (tab: SettingsTab) => void;
    isGuest: boolean;
    isMobile: boolean;
    isWeb: boolean;
}

export const SETTINGS_TABS = [
    { id: 'application', label: 'Application', icon: AppWindow, admin: false, webRestricted: false },
    { id: 'appearance', label: 'Appearance', icon: Palette, admin: false, webRestricted: false },
    { id: 'privacy', label: 'Privacy', icon: Shield, admin: false, webRestricted: false },
    { id: 'network', label: 'Network', icon: Network, admin: true, webRestricted: true },
    { id: 'security', label: 'Security', icon: FolderLock, admin: true, webRestricted: true },
    { id: 'keybinds', label: 'Keybinds', icon: Keyboard, admin: false, webRestricted: true },
    { id: 'about', label: 'About', icon: Info, admin: false, webRestricted: false },
] as const;

const SettingsSidebar = ({ activeTab, setActiveTab, isGuest, isMobile, isWeb }: SettingsSidebarProps) => {

    const visibleTabs = SETTINGS_TABS.filter(t => (!isGuest || !t.admin) && (!isWeb || !t.webRestricted));

    if (isMobile) {
        // Mobile behavior handled by Parent or different layout?
        // Implementation plan said "Refined Mobile View" - likely an Accordion in the content area OR a top scroller.
        // For "Full Screen Overlay", a Sidebar is hidden on mobile often.
        // Let's assume on Mobile this component might render a horizontal strip or simple list?
        // For now, let's keep it strictly vertical for the Desktop Sidebar slot.
        return null;
    }

    return (
        <div className="w-64 p-4 space-y-1 h-full overflow-y-auto">
            {visibleTabs.map(tab => (
                <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as SettingsTab)}
                    className={clsx(
                        "w-full flex items-center gap-3 px-4 py-2.5 rounded-xl font-display text-[15px] font-medium transition-colors",
                        activeTab === tab.id
                            ? "bg-gloss text-accent-ink shadow-gloss"
                            : "text-soft hover:bg-content/10 hover:text-content"
                    )}
                >
                    <tab.icon size={18} />
                    {tab.label}
                </button>
            ))}
        </div>
    );
};

export default SettingsSidebar;
