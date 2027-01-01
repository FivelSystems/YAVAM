import { countOf } from '../../utils/countOf';

interface UploadResultProps {
    added: number;
    /** Names of the files that were already in the library. */
    skipped: string[];
    errors: string[];
}

const ResultList = ({ title, entries }: { title: string; entries: string[] }) => (
    <section className="grid grid-cols-1 gap-2">
        <h3 className="font-semibold text-content">{title}</h3>
        <ul className="grid grid-cols-1 gap-1.5">
            {entries.map((entry, index) => (
                <li key={index} className="px-3.5 py-2 rounded-xl bg-content/5 [overflow-wrap:anywhere]">{entry}</li>
            ))}
        </ul>
    </section>
);

export const UploadResult = ({ added, skipped, errors }: UploadResultProps) => (
    <div className="grid grid-cols-1 gap-4 text-sm text-soft">
        <p>{added > 0 ? `${countOf(added, 'file')} ${added === 1 ? 'is' : 'are'} now in the library.` : 'The library stays as it was.'}</p>
        {errors.length > 0 && <ResultList title="Not added" entries={errors} />}
        {skipped.length > 0 && <ResultList title="Already there, skipped" entries={skipped} />}
    </div>
);
