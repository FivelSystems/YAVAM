import { inkOn, mix, readableOn, VISIBLE_CONTRAST } from './colour';
import { isDarkTheme, Theme } from './themes';

/** Chips and quiet buttons are `bg-content/10`. */
const CHIP_TINT = 0.1;

/**
 * Every colour variable the interface uses; `tailwind.config.js` names them. Text and status colours are adjusted
 * until they can be read on a chip of the lightest panel, so any seeds give a usable interface.
 */
export const themeVariables = ({ seeds, overrides = {} }: Theme): Record<string, string> => {
    const { bg, accent } = seeds;
    const isDark = isDarkTheme(seeds);
    const towardsText = (amount: number) => mix(bg, seeds.text, amount);

    const float = overrides.float ?? towardsText(0.17);
    const lineStrong = overrides.lineStrong ?? towardsText(0.42);
    const text = readableOn(float, seeds.text);
    const chip = mix(float, text, CHIP_TINT);
    const accentInk = inkOn(accent);
    const hasWhiteInk = accentInk === '#ffffff';

    return {
        '--bg': bg,
        '--surface': overrides.surface ?? towardsText(0.055),
        '--raised': overrides.raised ?? towardsText(0.12),
        '--float': float,
        '--line': overrides.line ?? towardsText(0.22),
        '--line-strong': lineStrong,
        '--text': text,
        '--text-2': readableOn(chip, overrides.text2 ?? towardsText(0.8)),
        '--text-3': readableOn(chip, overrides.text3 ?? towardsText(0.62)),
        '--accent': accent,
        // White text would stop being readable on a lighter accent.
        '--accent-hi': hasWhiteInk ? accent : mix(accent, '#ffffff', 0.22),
        '--accent-lo': mix(accent, '#000000', 0.36),
        '--accent-text': readableOn(chip, overrides.link ?? accent),
        '--on-accent': accentInk,
        '--go': readableOn(chip, seeds.go),
        '--danger': readableOn(chip, seeds.danger),
        '--warning': readableOn(chip, seeds.warning),
        '--duplicate': readableOn(chip, seeds.duplicate),
        '--on-status': isDark ? mix(bg, '#000000', 0.35) : '#ffffff',
        // How much white lights the top of a status colour; white text needs the plain colour.
        '--status-shine': isDark ? '22%' : '0%',
        '--heart': readableOn(float, overrides.heart ?? accent, VISIBLE_CONTRAST),
        '--star': readableOn(float, overrides.star ?? seeds.warning, VISIBLE_CONTRAST),
        '--on-text': readableOn(text, mix(bg, accent, 0.3)),
        '--edge': isDark ? text : '#ffffff',
        '--shade': mix(bg, '#000000', 0.65),
        '--unset': isDark ? lineStrong : towardsText(0.55),
    };
};