/** Colour maths for themes. Colours are always six-digit hex. */
export const HEX_COLOUR = /^#[0-9a-f]{6}$/i;

const BLACK = '#000000';
const WHITE = '#ffffff';
/** WCAG AA for body text. */
export const READABLE_CONTRAST = 4.5;
/** WCAG AA for icons and other large shapes. */
export const VISIBLE_CONTRAST = 3;
const CONTRAST_STEP = 0.06;
const INK_DARKNESS = 0.84;

const toChannels = (hex: string) => [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16));
const toHex = (channels: number[]) =>
    `#${channels.map(value => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, '0')).join('')}`;

export const mix = (from: string, to: string, amount: number): string => {
    const target = toChannels(to);
    return toHex(toChannels(from).map((value, index) => value + (target[index] - value) * amount));
};

export const luminance = (hex: string): number => {
    const [red, green, blue] = toChannels(hex)
        .map(value => value / 255)
        .map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

export const contrast = (first: string, second: string): number => {
    const [low, high] = [luminance(first), luminance(second)].sort((a, b) => a - b);
    return (high + 0.05) / (low + 0.05);
};

/** Moves a colour towards black or white, whichever is further from the background, until it reaches `ratio`. */
export const readableOn = (background: string, colour: string, ratio = READABLE_CONTRAST): string => {
    const goal = contrast(WHITE, background) > contrast(BLACK, background) ? WHITE : BLACK;
    for (let amount = 0; amount < 1; amount += CONTRAST_STEP) {
        const candidate = mix(colour, goal, amount);
        if (contrast(candidate, background) >= ratio) return candidate;
    }
    return goal;
};

/** Text for a solid fill: a dark shade of the fill itself when that can be read. */
export const inkOn = (fill: string): string => {
    const tinted = mix(fill, BLACK, INK_DARKNESS);
    if (contrast(tinted, fill) >= READABLE_CONTRAST) return tinted;
    return contrast(WHITE, fill) >= contrast(BLACK, fill) ? WHITE : BLACK;
};

/** `hue` in degrees, `saturation` and `lightness` from 0 to 1. */
export const fromHsl = (hue: number, saturation: number, lightness: number): string => {
    const reach = saturation * Math.min(lightness, 1 - lightness);
    return toHex([0, 8, 4].map(offset => {
        const position = (offset + hue / 30) % 12;
        return 255 * (lightness - reach * Math.max(-1, Math.min(position - 3, 9 - position, 1)));
    }));
};