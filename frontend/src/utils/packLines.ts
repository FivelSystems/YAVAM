/** Orders items so that every line is filled: later, smaller ones use the room a wide one leaves. */
export function packLines<T>(items: T[], columns: number, spanOf: (item: T) => number): T[] {
    const lines: { free: number; items: T[] }[] = [];
    let firstOpen = 0;
    for (const item of items) {
        const span = spanOf(item);
        let line = lines.slice(firstOpen).find(({ free }) => free >= span);
        if (!line) lines.push(line = { free: columns, items: [] });
        line.items.push(item);
        line.free -= span;
        while (firstOpen < lines.length && lines[firstOpen].free === 0) firstOpen++;
    }
    return lines.flatMap(line => line.items);
}
