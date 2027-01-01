import { LibraryList } from '../../library/LibraryList';
import { SettingSection } from '../components/SettingRow';

const stayOpen = () => undefined;

export const LibrariesSection = () => (
    <SettingSection title="Your libraries" note="A library is a folder with your packages. Press one to open it, or drag to change the order. Removing one from the list deletes no files.">
        <div className="rounded-2xl bg-surface p-2"><LibraryList onDone={stayOpen} /></div>
    </SettingSection>
);
