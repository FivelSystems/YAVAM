import { countOf } from '../../utils/countOf';

export interface AddResult {
    /** Copies that were made. */
    added: number;
    libraryCount: number;
    /** What was there already. */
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

const describeAdded = ({ added, libraryCount }: AddResult) => {
    if (added === 0) return libraryCount > 1 ? 'The libraries stay as they were.' : 'The library stays as it was.';
    if (libraryCount > 1) return `${countOf(added, 'file')} added across ${libraryCount} libraries.`;
    return `${countOf(added, 'file')} ${added === 1 ? 'is' : 'are'} now in the library.`;
};

export const UploadResult = ({ result }: { result: AddResult }) => (
    <div className="grid grid-cols-1 gap-4 text-sm text-soft">
        <p>{describeAdded(result)}</p>
        {result.errors.length > 0 && <ResultList title="Not added" entries={result.errors} />}
        {result.skipped.length > 0 && <ResultList title="Already there, skipped" entries={result.skipped} />}
    </div>
);
