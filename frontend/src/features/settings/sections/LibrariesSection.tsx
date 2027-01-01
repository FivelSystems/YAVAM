import { Button } from '../../../components/ui/Button';
import { useLibraryContext } from '../../../context/LibraryContext';
import { useLibraryWindow } from '../../library-manager/LibraryWindowContext';
import { SettingRow, SettingSection } from '../components/SettingRow';

export const LibrariesSection = () => {
    const { libraries, nameOf } = useLibraryContext();
    const { open } = useLibraryWindow();
    const isEmpty = libraries.length === 0;
    const title = isEmpty ? 'No libraries yet' : libraries.length === 1 ? '1 library' : `${libraries.length} libraries`;
    return (
        <SettingSection title="Your libraries" note="A library is a folder with your packages. Each has its own name, and its own rules for other devices.">
            <SettingRow title={title} note={libraries.map(nameOf).join(', ')}>
                <Button variant="secondary" onClick={() => open(isEmpty ? 'add' : 'libraries')}>{isEmpty ? 'Add a library…' : 'Manage libraries…'}</Button>
            </SettingRow>
        </SettingSection>
    );
};
