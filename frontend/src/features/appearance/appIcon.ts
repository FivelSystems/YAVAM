import { mix, readableOn, VISIBLE_CONTRAST } from './colour';
import { Theme } from './themes';

const WHITE = '#ffffff';
const BLACK = '#000000';
/** Sizes Windows asks for in the title bar, the tray and the taskbar, at common display scales. */
const WINDOW_ICON_SIZES = [16, 20, 24, 32, 40, 48, 64, 256];

const gradient = (id: string, from: string, to: string, direction = 'x1="0" y1="0" x2="0" y2="1"') =>
    `<linearGradient id="${id}" ${direction}><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;

/** The app icon in the colours of a theme. `build/appicon.svg` is this drawing in the default theme. */
export const appIconSvg = ({ seeds: { bg, accent } }: Theme): string => {
    const tile = mix(bg, accent, 0.28);
    const lead = readableOn(tile, accent, VISIBLE_CONTRAST);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    ${gradient('tile', tile, bg, 'x1="0" y1="0" x2="0.35" y2="1"')}
    <radialGradient id="glow" cx="0.5" cy="0.52" r="0.5"><stop offset="0" stop-color="${accent}" stop-opacity="0.5"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient>
    ${gradient('top', mix(lead, WHITE, 0.66), mix(lead, WHITE, 0.4))}
    ${gradient('left', mix(lead, WHITE, 0.12), mix(lead, BLACK, 0.06))}
    ${gradient('right', mix(lead, BLACK, 0.26), mix(lead, BLACK, 0.42))}
  </defs>
  <rect x="32" y="32" width="960" height="960" rx="232" fill="url(#tile)"/>
  <rect x="32" y="32" width="960" height="960" rx="232" fill="url(#glow)"/>
  <path d="M512 176 803 344V680L512 848 221 680V344Z" fill="${lead}" fill-opacity="0.16" stroke="${lead}" stroke-width="56" stroke-linejoin="round"/>
  <g stroke-width="20" stroke-linejoin="round">
    <path d="M512 334 672 426 512 518 352 426Z" fill="url(#top)" stroke="url(#top)"/>
    <path d="M352 450 500 535V702L352 617Z" fill="url(#left)" stroke="url(#left)"/>
    <path d="M672 450 524 535V702L672 617Z" fill="url(#right)" stroke="url(#right)"/>
  </g>
</svg>
`;
};

export const appIconUrl = (theme: Theme): string => `data:image/svg+xml,${encodeURIComponent(appIconSvg(theme))}`;

const renderSizes = async (url: string): Promise<string[]> => {
    const picture = new Image();
    picture.src = url;
    await picture.decode();
    return WINDOW_ICON_SIZES.map(size => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        const pen = canvas.getContext('2d')!;
        pen.imageSmoothingQuality = 'high';
        pen.drawImage(picture, 0, 0, size, size);
        return canvas.toDataURL('image/png').split(',')[1];
    });
};

/** Shows the icon on the browser tab and, in the desktop app, on the window, the taskbar and the tray. */
export const showAppIcon = async (theme: Theme): Promise<void> => {
    const url = appIconUrl(theme);
    const tabIcon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (tabIcon) {
        tabIcon.type = 'image/svg+xml';
        tabIcon.href = url;
    }
    const setAppIcon = window.go?.main?.App?.SetAppIcon;
    if (setAppIcon) await setAppIcon(await renderSizes(url));
};
