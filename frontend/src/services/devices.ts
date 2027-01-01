/** A device that paired or signed in. */
export interface Device {
    id: string;
    deviceName: string;
    lastSeenAt: string;
    /** YAVAM's own session on this computer. */
    isSystem: boolean;
}

/** The server checks every open page each 10 seconds, so this forgives two misses. */
const CONNECTED_WITHIN_MS = 30_000;

export const nameOf = ({ deviceName }: Device) => deviceName || 'Unknown device';

export const isConnected = ({ lastSeenAt }: Device) => Date.now() - new Date(lastSeenAt).getTime() < CONNECTED_WITHIN_MS;

/** Every other device that may connect. Only the host can ask. */
export const listDevices = async (): Promise<Device[]> => {
    // @ts-ignore
    const sessions: Device[] | null = await window.go.main.App.ListSessions();
    return (sessions ?? []).filter(({ isSystem }) => !isSystem);
};

export const whoIsConnected = (devices: Device[]) =>
    devices.length > 2 ? `${devices.length} devices are connected`
        : `${devices.map(nameOf).join(' and ')} ${devices.length === 1 ? 'is' : 'are'} connected`;
