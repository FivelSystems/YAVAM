import plugin from 'tailwindcss/plugin';
import typography from '@tailwindcss/typography';

/** Colours come from the active theme (see src/features/appearance/themeVariables.ts). */
const themed = variable => `color-mix(in srgb, var(${variable}) calc(<alpha-value> * 100%), transparent)`;
/** Corners follow the "Corners" setting. */
const rounded = px => `calc(${px}px * var(--round))`;

/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            // Stacking scale for full-screen layers. Toasts must stay above the highest modal in use (currently z-[110]).
            zIndex: {
                modal: '60',
                toast: '200',
            },
            colors: {
                canvas: themed('--bg'),
                surface: themed('--surface'),
                raised: themed('--raised'),
                float: themed('--float'),
                line: { DEFAULT: themed('--line'), strong: themed('--line-strong') },
                content: themed('--text'),
                soft: themed('--text-2'),
                muted: themed('--text-3'),
                inverse: themed('--on-text'),
                accent: { DEFAULT: themed('--accent'), hi: themed('--accent-hi'), lo: themed('--accent-lo'), text: themed('--accent-text'), ink: themed('--on-accent') },
                go: themed('--go'),
                danger: themed('--danger'),
                warning: themed('--warning'),
                duplicate: themed('--duplicate'),
                heart: themed('--heart'),
                star: themed('--star'),
                status: { ink: themed('--on-status') },
                edge: themed('--edge'),
                unset: themed('--unset'),
                shade: themed('--shade'),
            },
            borderRadius: {
                sm: rounded(6),
                DEFAULT: rounded(8),
                md: rounded(12),
                lg: rounded(16),
                xl: rounded(22),
                '2xl': rounded(28),
                '3xl': rounded(34),
                pill: rounded(24),
            },
            fontFamily: {
                sans: ['"Nunito Variable"', '"Segoe UI"', 'system-ui', 'sans-serif'],
                display: ['"Fredoka Variable"', '"Segoe UI"', 'sans-serif'],
            },
            backgroundImage: {
                gloss: 'linear-gradient(var(--accent-hi), var(--accent))',
                sheen: 'linear-gradient(165deg, rgb(255 255 255 / .14), transparent 32%)',
                hatch: 'repeating-linear-gradient(45deg, var(--raised) 0 9px, var(--float) 9px 18px)',
                glow: 'radial-gradient(70% 55% at 78% -8%, color-mix(in srgb, var(--accent) 20%, transparent), transparent), radial-gradient(50% 45% at 0% 105%, color-mix(in srgb, var(--accent) 13%, transparent), transparent)',
                'glow-corner': 'radial-gradient(80% 60% at 85% 0%, color-mix(in srgb, var(--accent) 12%, transparent), transparent)',
            },
            boxShadow: {
                gloss: 'inset 0 1.5px 0 rgb(255 255 255 / .45)',
                candy: 'inset 0 1.5px 0 rgb(255 255 255 / .5), 0 4px 0 var(--accent-lo), 0 10px 24px color-mix(in srgb, var(--accent) 25%, transparent)',
                'candy-pressed': 'inset 0 1.5px 0 rgb(255 255 255 / .5), 0 1px 0 var(--accent-lo)',
                'candy-danger': '0 4px 0 color-mix(in srgb, var(--danger) 64%, black)',
                picture: '0 6px 18px rgb(0 0 0 / .25)',
                'picture-lifted': '0 18px 34px rgb(0 0 0 / .42), 0 0 34px color-mix(in srgb, var(--accent) 20%, transparent)',
                panel: 'inset 0 0 0 1px color-mix(in srgb, var(--text) 7%, transparent), 0 12px 32px rgb(0 0 0 / .35)',
                floating: 'inset 0 1.5px 0 rgb(255 255 255 / .13), 0 20px 54px rgb(0 0 0 / .5)',
                sticker: '0 4px 10px rgb(0 0 0 / .35)',
            },
            transitionTimingFunction: {
                spring: 'var(--spring)',
            },
            keyframes: {
                pop: { from: { opacity: '0', transform: 'translateY(10px) scale(.95)' } },
                squish: { '0%': { transform: 'scale(.4)' }, '55%': { transform: 'scale(1.25, .85)' } },
                locate: { '50%': { boxShadow: '0 0 0 6px color-mix(in srgb, var(--accent) 60%, transparent)' } },
            },
            animation: {
                pop: 'pop .28s var(--spring)',
                squish: 'squish .45s var(--spring)',
                locate: 'locate .75s ease-out 4',
            },
        },
    },
    plugins: [
        typography,
        plugin(({ addVariant }) => {
            /** Movement that only the "Playful" setting wants. */
            addVariant('playful', ':root[data-motion="full"] &');
        }),
    ],
}
