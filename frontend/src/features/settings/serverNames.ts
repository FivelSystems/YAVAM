/** How many refused names are listed. The backend keeps one more, which tells that there were others. */
export const REFUSED_LIMIT = 5;
export const ONLY_YOURS = 'Allow it only if you typed that name yourself.';

const LONG_NAME = 60;
const LONG_START = 24;
const LONG_END = 28;

export const isLongName = (name: string) => name.length > LONG_NAME;

/** Keeps both ends: the end of a name says who it belongs to. */
export const shortName = (name: string) => (isLongName(name) ? `${name.slice(0, LONG_START)}…${name.slice(-LONG_END)}` : name);

/** The name inside a pasted address, to show it before it is added. The backend decides what is a name. */
export const nameInAddress = (typed: string) =>
    typed.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/\.$/, '');
