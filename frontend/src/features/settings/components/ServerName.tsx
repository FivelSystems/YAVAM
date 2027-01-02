import { Fragment } from 'react';

/** A name that breaks after its dots first, so a long one stays readable. */
export const ServerName = ({ name }: { name: string }) => (
    <span className="min-w-0 font-mono text-content [overflow-wrap:anywhere]">
        {name.split('.').map((part, index) => <Fragment key={index}>{index > 0 && <>.<wbr /></>}{part}</Fragment>)}
    </span>
);
