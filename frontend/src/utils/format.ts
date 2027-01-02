/** Such as "January 2, 2027". */
export const formatDay = (date: Date): string => date.toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' });

export const formatBytes = (bytes: number, decimals: number = 2): string => {
    if (bytes === 0 || !bytes) return '0 B';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
};
