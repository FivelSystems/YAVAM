/** The app icon, drawn in the colours of the theme. */
export const Logo = ({ className }: { className?: string }) => (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
        <path className="fill-accent/20 stroke-accent" strokeWidth={1.7} strokeLinejoin="round" d="M12 1.8 21 7v10l-9 5.2L3 17V7z" />
        <path className="fill-accent-hi" d="m12 6.6 4.8 2.8L12 12.2 7.2 9.4z" />
        <path className="fill-accent" d="M7.2 9.4 12 12.2v5.6L7.2 15z" />
        <path className="fill-accent-lo" d="M16.8 9.4 12 12.2v5.6l4.8-2.8z" />
    </svg>
);
