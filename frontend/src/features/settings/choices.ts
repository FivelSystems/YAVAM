/** Options for a few numbers, keeping one chosen in an earlier version selectable. */
export const withCurrent = (choices: number[], current: number) =>
    [...new Set([...choices, current])].sort((a, b) => a - b).map(choice => ({ value: String(choice), label: String(choice) }));
