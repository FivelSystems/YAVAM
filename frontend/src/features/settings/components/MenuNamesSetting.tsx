import { useKeybind } from '../../../context/KeybindContext';
import { useIsPhone } from '../../../hooks/useIsPhone';
import { useMenuNames } from '../../../hooks/useMenuNames';
import { showKeys } from '../../../services/keybinds/keys';
import { SettingToggle } from './SettingRow';

export const MenuNamesSetting = () => {
    const { hasNames, setHasNames } = useMenuNames();
    const { definitions } = useKeybind();
    const isPhone = useIsPhone();
    const keys = definitions.find(({ id }) => id === 'toggle_menu_names')?.defaultKeys ?? [];
    const hint = isPhone ? ' You can also swipe the menu up or down.' : keys.length ? ` You can also press ${showKeys(keys)}.` : '';
    return <SettingToggle title="Names in the menu" note={`Off shows icons only.${hint}`} checked={hasNames} onChange={setHasNames} />;
};
