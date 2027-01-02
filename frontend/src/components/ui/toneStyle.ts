import { CSSProperties } from 'react';

/** The accent is the one colour that does not share its ink with the status colours. */
const ACCENT = 'var(--accent)';

/** Background for something filled with the tone. Goes with `text-[var(--tone-ink)]`. */
export const TONE_FILL = 'text-[var(--tone-ink)] bg-[linear-gradient(var(--tone-hi),var(--tone))]';

/** Colours everything inside by one theme colour: `--tone`, its lighter top edge and the text that can be read on it. */
export const toneStyle = (tone: string) => ({
    '--tone': tone,
    '--tone-hi': tone === ACCENT ? 'var(--accent-hi)' : `color-mix(in srgb, ${tone}, white var(--status-shine))`,
    '--tone-ink': tone === ACCENT ? 'var(--on-accent)' : 'var(--on-status)',
}) as CSSProperties;
