import { UsageGap } from '../../services/usage';
import { TakenDownGap } from '../../services/takenDown';
import { asksForTakenDown, asksForUnused, parseSearchQuery } from '../../utils/search';

export type Unanswered = 'unused' | 'taken-down';

/** What a search asks for that nobody can know yet, or null. */
export const unansweredIn = (query: string, { usageGap, takenDownGap }: { usageGap: UsageGap; takenDownGap: TakenDownGap }): Unanswered | null => {
    const parsed = parseSearchQuery(query);
    if (usageGap && asksForUnused(parsed)) return 'unused';
    return takenDownGap && asksForTakenDown(parsed) ? 'taken-down' : null;
};
