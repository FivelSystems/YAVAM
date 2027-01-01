/** "1 package", "1,204 packages". */
export const countOf = (count: number, noun: string): string => `${count.toLocaleString()} ${noun}${count === 1 ? '' : 's'}`;
