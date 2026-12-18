export let hap;
export function setHap(hapInstance) {
    hap = hapInstance;
}
export const isTestHomebridge = process.env.TEST_HOMEBRIDGE === 'true';
