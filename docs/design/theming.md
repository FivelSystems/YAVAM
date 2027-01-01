# Design: Appearance & theme system

> **Status:** Built for 1.4.
> **Roadmap:** [Theming](../roadmap/theming.md).

The code lives in `frontend/src/features/appearance/`.

## From a few colours to a full theme

A theme stores seven **seeds**: background, text, accent, and the four status colours
(enabled, corrupt, obsolete, duplicate). `themeVariables.ts` derives every other
colour from them. A theme may also set some derived colours by hand (**overrides**).

Text and status colours are adjusted until they reach a contrast of 4.5:1 on the
lightest panel, so any seeds give a readable interface.

The result is written as CSS variables on the root element, and `tailwind.config.js`
gives each one a name (`bg-surface`, `text-muted`, `text-accent-ink`). Components use
only those names, never fixed palette colours such as `bg-gray-800`.

## Corners and movement

- **Corners** sets `--round`, which multiplies every radius. Pill shapes use
  `rounded-pill` or `rounded-xl`, because `rounded-full` ignores the setting; only
  true circles use `rounded-full`.
- **Movement** sets `data-motion` on the root element. The `playful:` Tailwind variant
  applies only at the fullest setting. The system's reduced-motion preference is
  respected.

## App icon

`appIcon.ts` draws the icon as SVG from a theme's background and accent colours. The
browser tab uses the SVG directly. In the desktop app the frontend renders it to PNG in
several sizes and calls `SetAppIcon`; `pkg/appicon` checks the images, sets them on the
window (`WM_SETICON`, which the taskbar follows) and keeps an `.ico` for the tray.

The icon inside the `.exe`, which Explorer and pinned shortcuts show, cannot change. It
is the icon of the default theme: `build/appicon.svg` holds that drawing, and a test fails
when the two differ. After changing the default theme or the drawing, regenerate
`build/appicon.svg`, `build/appicon.png`, `build/windows/icon.ico` and
`frontend/public/favicon.png`.

## Theme files: safety model

A theme file is a `.css` file of at most 64 KB. It is never loaded as a stylesheet:
only the declarations below are read from its text, and only when the value is a plain
six-digit hex colour. Everything else is ignored, so a file cannot add styles,
selectors or addresses to load. A file must set at least the background, text and
accent colours.

```css
/* Seeds */
--yavam-bg-primary          --yavam-text-primary
--yavam-accent              --yavam-card-enabled
--yavam-card-corrupt        --yavam-card-obsolete
--yavam-card-duplicate

/* Overrides */
--yavam-bg-secondary        --yavam-bg-card
--yavam-bg-modal            --yavam-border
--yavam-accent-secondary    --yavam-text-secondary
--yavam-text-muted
```

## Storage

The active theme, custom themes, corners and movement are per-device preferences in
`localStorage` under `yavam-appearance`. Stored colours are checked again when read.

The theme is stored at the first launch even when nobody picks one, so changing
`DEFAULT_THEME_ID` later affects new installations only.
