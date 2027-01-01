import { CSSProperties } from 'react';
import { useAppearance } from '../AppearanceContext';
import { appIconUrl } from '../appIcon';

interface AppIconProps {
    alt: string;
    className?: string;
    style?: CSSProperties;
}

/** The full app icon, as shown on the taskbar, in the colours of the theme. */
export const AppIcon = ({ alt, className, style }: AppIconProps) => {
    const { theme } = useAppearance();
    return <img src={appIconUrl(theme)} alt={alt} className={className} style={style} />;
};
