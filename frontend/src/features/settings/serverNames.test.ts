import { describe, expect, it } from 'vitest';
import { nameInAddress, shortName } from './serverNames';

describe('serverNames', () => {
    it.each([
        ['http://Desk.Example:18888/', 'desk.example'],
        ['https://nas.lan/#/settings?x=1', 'nas.lan'],
        [' home. ', 'home'],
        ['home', 'home'],
    ])('finds the name in %s', (typed, name) => expect(nameInAddress(typed)).toBe(name));

    it('keeps both ends of a long name', () => {
        const long = `living-room-computer.${'network.'.repeat(12)}example.net`;
        expect(shortName(long)).toMatch(/^living-room-computer.*….*example\.net$/);
        expect(shortName('home')).toBe('home');
    });
});
