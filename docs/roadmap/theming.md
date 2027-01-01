# Appearance & theme system

> **Status:** 🔨 Building · **Horizon:** Now · **Targets:** 1.4, 2.0.
> [Roadmap index](../ROADMAP.md) · **Spec:** [design/theming.md](../design/theming.md).

Give YAVAM a warmer, rounder look and let everyone make it their own, without letting
a theme file do anything except change colours.

## Delivers

- A new look across the whole app: a floating menu and details panel, larger pictures
  with short labels for problems, and a bar with the actions for picked packages.
- Built-in themes: Classic (the colours of earlier versions, default in 1.4), Rose, Graphite, Grape, Matcha, AMOLED, Light, Catppuccin
  Mocha, Catppuccin Latte and Base16 Ocean.
- A theme editor that starts from a few colours, works out the rest, and keeps text
  readable whatever is picked.
- Theme files that can be exported, shared and imported. Only recognised colours are
  read from a file.
- A choice of corner shape and amount of movement.
- An app icon that follows the theme.

Each device keeps its own appearance, so a phone and the desktop can differ.

From 2.0, new installations start in Rose. People who already use YAVAM keep the theme
they have.
