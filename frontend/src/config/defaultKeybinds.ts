import { KeybindDefinition } from "../services/keybinds/types";

export const DEFAULT_KEYBINDS: KeybindDefinition[] = [
    // General
    {
        id: "open_settings",
        label: "Open Settings",
        category: "general",
        defaultKeys: ["CTRL", ","]
    },
    {
        id: "toggle_privacy",
        label: "Toggle Privacy Mode",
        category: "privacy",
        defaultKeys: ["V"]
    },

    // Navigation
    {
        id: "toggle_sidebar",
        label: "Toggle Filters",
        category: "navigation",
        defaultKeys: ["TAB"]
    },
    {
        id: "toggle_menu_names",
        label: "Fold or Unfold Menu",
        category: "navigation",
        defaultKeys: ["B"]
    },
    {
        id: "focus_search",
        label: "Focus Search",
        category: "navigation",
        defaultKeys: ["CTRL", "F"]
    },

    // Actions
    {
        id: "select_all",
        label: "Select All",
        category: "actions",
        defaultKeys: ["CTRL", "A"]
    },
    {
        id: "pocket_add",
        label: "Add Selected to Pocket",
        category: "actions",
        defaultKeys: ["A"]
    },
    {
        id: "pocket_remove",
        label: "Take Selected out of Pocket",
        category: "actions",
        defaultKeys: ["SHIFT", "A"]
    },
    {
        id: "toggle_selected",
        label: "Enable or Disable Selected",
        category: "actions",
        defaultKeys: ["T"]
    },
    {
        id: "install_selected",
        label: "Install Selected to Other Libraries",
        category: "actions",
        defaultKeys: ["I"]
    },
    {
        id: "delete_selected",
        label: "Delete Selected",
        category: "actions",
        defaultKeys: ["DELETE"]
    },
    {
        id: "delete_with_dependencies",
        label: "Delete Selected with Dependencies",
        category: "actions",
        defaultKeys: ["SHIFT", "I"]
    },
    {
        id: "copy_file_to_clipboard",
        label: "Copy File to Clipboard",
        category: "actions",
        defaultKeys: ["CTRL", "C"]
    },
    {
        id: "clear_selection",
        label: "Clear Selection / Close",
        category: "general",
        defaultKeys: ["ESCAPE"]
    },
    {
        id: "refresh",
        label: "Refresh Library",
        category: "actions",
        defaultKeys: ["F5"]
    },

    {
        id: "select_prev",
        label: "Select Previous Package",
        category: "navigation",
        defaultKeys: ["LEFT"]
    },
    {
        id: "select_next",
        label: "Select Next Package",
        category: "navigation",
        defaultKeys: ["RIGHT"]
    },
    {
        id: "select_prev_add",
        label: "Add Previous to Selection",
        category: "navigation",
        defaultKeys: ["CTRL", "LEFT"]
    },
    {
        id: "select_next_add",
        label: "Add Next to Selection",
        category: "navigation",
        defaultKeys: ["CTRL", "RIGHT"]
    },
    {
        id: "prev_page",
        label: "Previous Page",
        category: "navigation",
        defaultKeys: ["SHIFT", "LEFT"]
    },
    {
        id: "next_page",
        label: "Next Page",
        category: "navigation",
        defaultKeys: ["SHIFT", "RIGHT"]
    },
    {
        id: "random_pkg",
        label: "Random Package",
        category: "navigation",
        defaultKeys: ["R"]
    }
];
