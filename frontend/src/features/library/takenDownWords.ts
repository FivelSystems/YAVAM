import { TakenDown } from '../../services/takenDown';
import { formatDay } from '../../utils/format';

const HUB = 'VaM Hub';

/** "the VaM Hub", but other sources by their bare name. */
export const sourceName = (source: string) => (source === HUB ? `the ${HUB}` : source);
const capitalised = (text: string) => text[0].toUpperCase() + text.slice(1);
const dayOf = (seconds: number) => formatDay(new Date(seconds * 1000));

export const describeTakenDown = ({ source, lastSeen, older }: TakenDown) => [
    `${capitalised(sourceName(source))} no longer has ${older ? 'this version' : 'it'}.`,
    lastSeen ? `YAVAM last saw it there on ${dayOf(lastSeen)}.` : 'It was already gone when YAVAM first looked there.',
    older && `Only the older v${older} is still online.`,
].filter(Boolean).join(' ');

/** The same for a list, where the name stands above it. */
export const takenDownFacts = ({ source, lastSeen, older }: TakenDown) =>
    [source, lastSeen ? `last seen ${dayOf(lastSeen)}` : 'gone before YAVAM first looked', older && `only v${older} is still online`].filter(Boolean).join(' · ');
