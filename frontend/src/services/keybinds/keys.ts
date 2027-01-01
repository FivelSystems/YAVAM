const MODIFIER_KEYS = ['CONTROL', 'SHIFT', 'ALT', 'META'];
const STORED_NAMES: Record<string, string> = { ' ': 'SPACE', ARROWLEFT: 'LEFT', ARROWRIGHT: 'RIGHT', ARROWUP: 'UP', ARROWDOWN: 'DOWN' };
const SHOWN_NAMES: Record<string, string> = { LEFT: '←', RIGHT: '→', UP: '↑', DOWN: '↓', CTRL: 'Ctrl', SHIFT: 'Shift', ALT: 'Alt', META: 'Win', SPACE: 'Space', ESCAPE: 'Esc', DELETE: 'Delete', TAB: 'Tab', ENTER: 'Enter' };

/** The pressed combination as shortcuts store it, or null while only modifiers are held. */
export const keysFromEvent = (e: KeyboardEvent): string[] | null => {
    const key = e.key.toUpperCase();
    if (MODIFIER_KEYS.includes(key)) return null;
    const modifiers = [e.ctrlKey && 'CTRL', e.shiftKey && 'SHIFT', e.altKey && 'ALT', e.metaKey && 'META'].filter((name): name is string => Boolean(name));
    return [...modifiers, STORED_NAMES[key] ?? key];
};

const normalize = (keys: string[]) => keys.map(key => STORED_NAMES[key.toUpperCase()] ?? key.toUpperCase()).sort().join('+');

export const isSameKeys = (a: string[], b: string[]) => normalize(a) === normalize(b);

export const showKeys = (keys: string[]) => keys.map(key => SHOWN_NAMES[STORED_NAMES[key.toUpperCase()] ?? key.toUpperCase()] ?? key).join(' + ');
