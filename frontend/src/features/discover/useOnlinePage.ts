import { useCallback, useEffect, useState } from 'react';
import { browseOnline, countOnline, OnlineCounts, OnlinePage, tryHubAgain } from '../../services/discover';
import { onHostEvent } from '../../services/host';
import { Search } from './DiscoverContext';

/** Hub pages with more than one file make a page longer, so very large ones would be slow. */
const MOST_PER_PAGE = 100;

/** Counts up whenever packages of a library changed, because that changes what is installed or missing. */
export const useLibraryRevision = () => {
    const [revision, setRevision] = useState(0);
    useEffect(() => {
        const stops = ['library:changed', 'libraries:changed'].map(event => onHostEvent(event, () => setRevision(number => number + 1)));
        return () => stops.forEach(stop => stop());
    }, []);
    return revision;
};

interface Result {
    /** What it was asked for. Something else means that the next answer is on its way. */
    asked: string;
    page: OnlinePage | null;
    error: unknown;
}

/** One page of online packages for a search. The last one stays while the next one loads. */
export const useOnlinePage = (search: Search, library: string, itemsPerPage: number, isOnline: boolean) => {
    const revision = useLibraryRevision();
    const [attempt, setAttempt] = useState(0);
    const [result, setResult] = useState<Result>({ asked: '', page: null, error: null });
    const [counts, setCounts] = useState<OnlineCounts | null>(null);
    const query = JSON.stringify({ ...search, library, perPage: Math.min(itemsPerPage, MOST_PER_PAGE) });

    useEffect(() => {
        if (!isOnline) return;
        let isCurrent = true;
        browseOnline(JSON.parse(query))
            .then(page => { if (isCurrent) setResult({ asked: query, page, error: null }); })
            .catch(error => { if (isCurrent) setResult({ asked: query, page: null, error }); });
        return () => { isCurrent = false; };
    }, [query, revision, attempt, isOnline]);

    useEffect(() => {
        setCounts(null);
    }, [library]);

    const hasAnswer = result.page !== null;
    useEffect(() => {
        if (!isOnline || !hasAnswer || !library) return;
        let isCurrent = true;
        countOnline(library).then(next => { if (isCurrent) setCounts(next); }).catch(() => { /* The page itself tells that the Hub is down. */ });
        return () => { isCurrent = false; };
    }, [library, revision, isOnline, hasAnswer]);

    const retry = useCallback(async () => {
        await tryHubAgain().catch(() => undefined);
        setResult({ asked: '', page: null, error: null });
        setAttempt(number => number + 1);
    }, []);

    return { page: result.page, shownQuery: result.asked, error: result.error, counts, isLoading: result.asked !== query, retry };
};
