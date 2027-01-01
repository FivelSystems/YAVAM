import { describe, expect, it } from 'vitest';
import { DEFAULT_KEYBINDS } from '../../config/defaultKeybinds';
import { findSettings, settingEntries } from './settingsIndex';

const surroundings = { isHost: true, isPhone: false, isServerRunning: false, shortcuts: DEFAULT_KEYBINDS };
const find = (query: string, changes = {}) => findSettings(query, settingEntries({ ...surroundings, ...changes }), () => 'Section').map(({ title }) => title);

describe('findSettings', () => {
    it('finds settings by other words, and matching titles first', () => {
        expect(find('cache')).toEqual(['Saved images']);
        expect(find('PASSWORD')[0]).toBe('Password');
        expect(find('password')).toContain('Activity');
        expect(find('hide names')).toEqual(['Hide package names too', 'Hide creator names too']);
        expect(find('nothing like this')).toEqual([]);
    });

    it('offers only what the page shows', () => {
        expect(find('port', { isHost: false })).not.toContain('Port');
        expect(find('image size', { isPhone: true })).toEqual([]);
        expect(find('devices')).not.toContain('Devices');
        expect(find('devices', { isServerRunning: true })).toContain('Devices');
        expect(find('devices', { isServerRunning: true })[0]).toBe('Devices');
    });
});
