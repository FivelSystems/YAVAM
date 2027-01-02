import { DependencyLocation } from '../types';
import { hostApp, isHost, request } from './host';

/** The best copy of each package in all libraries this device may open, by the id that was asked for. Ids of versions and of families both work. */
export const locateDependencies = async (ids: string[]): Promise<Record<string, DependencyLocation>> =>
    (await (isHost() ? hostApp().LocateDependencies(ids) : request('/api/packages/locate', { ids }))) ?? {};
