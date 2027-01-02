import { KeybindDefinition } from '../../services/keybinds/types';

export interface SettingEntry {
    section: string;
    /** The title it has on its page, which is also how the page finds it again. */
    title: string;
    /** Other words people look for. */
    words?: string;
    isHostOnly?: boolean;
    isHiddenOnPhones?: boolean;
}

const ENTRIES: SettingEntry[] = [
    { section: 'general', title: 'Keep YAVAM in the tray when I close it', words: 'run running background hide minimise minimize quit exit', isHostOnly: true },
    { section: 'general', title: 'Notifications at once', words: 'messages toasts alerts popups' },
    { section: 'appearance', title: 'Theme', words: 'colour color dark light mode skin style classic rose' },
    { section: 'appearance', title: 'Make it yours', words: 'colour color custom accent own theme import export background text' },
    { section: 'appearance', title: 'Names in the menu', words: 'sidebar icons labels fold rail' },
    { section: 'appearance', title: 'Corners', words: 'round sharp' },
    { section: 'appearance', title: 'Movement', words: 'animation motion reduce' },
    { section: 'browsing', title: 'Packages per page', words: 'page size amount paging' },
    { section: 'browsing', title: 'Image size', words: 'grid thumbnails bigger smaller zoom', isHiddenOnPhones: true },
    { section: 'privacy', title: 'Hide what is on screen', words: 'private mode blur nsfw images' },
    { section: 'privacy', title: 'Blur', words: 'strength images' },
    { section: 'privacy', title: 'Hide package names too' },
    { section: 'privacy', title: 'Hide creator names too' },
    { section: 'privacy', title: 'Look for packages online', words: 'discover hub internet web download', isHostOnly: true },
    { section: 'libraries', title: 'Your libraries', words: 'folder path addonpackages add remove order', isHostOnly: true },
    { section: 'web-server', title: 'Run the web server', words: 'remote phone tablet browser network lan address url', isHostOnly: true },
    { section: 'web-server', title: 'Activity', words: 'log history wrong password refused connections', isHostOnly: true },
    { section: 'web-server', title: 'Password', words: 'change login sign in security', isHostOnly: true },
    { section: 'web-server', title: 'Other names for this computer', words: 'tailscale vpn host dns domain name allow refused unknown', isHostOnly: true },
    { section: 'web-server', title: 'Reachable from', words: 'network address localhost ip', isHostOnly: true },
    { section: 'web-server', title: 'Allow the password on other devices', words: 'login sign in', isHostOnly: true },
    { section: 'web-server', title: 'Let guests look around', words: 'public access', isHostOnly: true },
    { section: 'web-server', title: 'Port', words: 'advanced 18888', isHostOnly: true },
    { section: 'data', title: 'Backup', words: 'export restore import save', isHostOnly: true },
    { section: 'data', title: 'Saved images', words: 'cache thumbnails clear space', isHostOnly: true },
    { section: 'data', title: 'App folder', words: 'logs database files location', isHostOnly: true },
    { section: 'data', title: 'Reset YAVAM', words: 'erase delete start over factory', isHostOnly: true },
    { section: 'about', title: 'Updates', words: 'version check new', isHostOnly: true },
    { section: 'about', title: 'Which versions', words: 'stable unstable beta channel', isHostOnly: true },
    { section: 'about', title: 'About', words: 'report problem bug project page' },
];
/** These exist only while the server runs. */
const RUNNING_SERVER_ENTRIES: SettingEntry[] = [
    { section: 'web-server', title: 'Start it together with YAVAM', words: 'autostart automatic server', isHostOnly: true },
    { section: 'web-server', title: 'Devices', words: 'pair disconnect phone tablet code sign in', isHostOnly: true },
];

interface Surroundings {
    isHost: boolean;
    isPhone: boolean;
    isServerRunning: boolean;
    shortcuts: KeybindDefinition[];
}

export const settingEntries = ({ isHost, isPhone, isServerRunning, shortcuts }: Surroundings) =>
    [
        ...ENTRIES,
        ...(isServerRunning ? RUNNING_SERVER_ENTRIES : []),
        ...shortcuts.filter(({ hidden }) => !hidden).map(({ label }) => ({ section: 'shortcuts', title: label, words: 'keyboard keys hotkey', isHostOnly: true })),
    ].filter((entry: SettingEntry) => (isHost || !entry.isHostOnly) && !(isPhone && entry.isHiddenOnPhones));

/** Every typed word must be in the title, the section's name or the other words. The exact title comes first, then titles with every word. */
export const findSettings = (query: string, entries: SettingEntry[], sectionLabel: (id: string) => string) => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const hasAll = (text: string) => words.every(word => text.toLowerCase().includes(word));
    const rank = ({ title }: SettingEntry) => (title.toLowerCase() === words.join(' ') ? 0 : hasAll(title) ? 1 : 2);
    return entries
        .filter(entry => hasAll(`${entry.title} ${sectionLabel(entry.section)} ${entry.words ?? ''}`))
        .sort((a, b) => rank(a) - rank(b));
};
