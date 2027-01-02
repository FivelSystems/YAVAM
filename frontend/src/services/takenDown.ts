import { VarPackage } from '../types';
import { hostApp, isHost, request } from './host';

export const TAKEN_DOWN_CHANGED = 'taken-down:changed';

/** Why nobody can say what was taken down. `unknown`: this device may not ask. */
export type TakenDownGap = '' | 'off' | 'checking' | 'unreachable' | 'unknown';

/** A package version that an online source had, while no source has it or a newer one now. */
export interface TakenDown {
    source: string;
    /** Unix seconds; 0 if it was gone before YAVAM first looked. */
    lastSeen: number;
    /** The newest version that is still online, or "". Always an older one. */
    older: string;
}

export interface TakenDownAnswer {
    gap: TakenDownGap;
    /** By {@link idOf}. */
    packages: Record<string, TakenDown>;
}

/** May start a check on the computer, which ends with {@link TAKEN_DOWN_CHANGED}. */
export const fetchTakenDown = async (): Promise<TakenDownAnswer> => (isHost() ? hostApp().GetTakenDown() : request('/api/packages/taken-down', {}));

/** A package in this very version, as the host names it. */
export const idOf = ({ fileName }: VarPackage) => fileName.toLowerCase().replace(/\.var(\.disabled)?$/, '');
