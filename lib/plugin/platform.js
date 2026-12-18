import { HatchBabyApi } from "./api.js";
import { hap, isTestHomebridge } from "../shared/hap.js";
import { delay, useLogger } from "../shared/util.js";
import { LightAndSoundMachineAccessory } from "../shared/light-and-sound-machine.js";
import { SoundMachineAccessory } from "../shared/sound-machine.js";
import { WhiteNoiseMachineAccessory } from "../shared/white-noise-machine.js";
import { RestMini } from "./rest-mini.js";
import { RestoreAccessory } from "./restore-accessory.js";
import { RestIot } from "./rest-iot.js";
import { Restore } from "./restore.js";
import { RestBaby } from "./rest-baby.js";
import { RestBabyAccessory } from "./rest-baby-accessory.js";
export const pluginName = 'homebridge-hatch-white-noise';
export const platformName = 'HatchWhiteNoise';
const initialConnectRetryDelay = 30 * 1000, maxConnectRetryDelay = 10 * 60 * 1000;
export class HatchBabyRestPlatform {
    log;
    config;
    api;
    homebridgeAccessories = {};
    constructor(log, config, api) {
        this.log = log;
        this.config = config;
        this.api = api;
        useLogger({
            logInfo(message) {
                log.info(message);
            },
            logError(message) {
                log.error(message);
            },
        });
        if (!config) {
            this.log.info('No configuration found for platform HatchWhiteNoise');
            return;
        }
        this.api.on('didFinishLaunching', () => {
            this.log.debug('didFinishLaunching');
            this.connectToApiWithRetry().catch((e) => {
                this.log.error('Error connecting to API');
                this.log.error(e);
            });
        });
        this.homebridgeAccessories = {};
    }
    async connectToApiWithRetry() {
        let retryDelay = initialConnectRetryDelay;
        for (;;) {
            try {
                await this.connectToApi();
                return;
            }
            catch (e) {
                // The rest client only retries network-level failures - an HTTP
                // error response at boot (e.g. a 429 from login, or a 5xx from the
                // Hatch API) lands here. Without a retry, cached accessories would
                // sit in HomeKit responding to nothing until homebridge is restarted
                this.log.error('Error connecting to API');
                this.log.error(e);
                this.log.error(`Retrying connection in ${Math.round(retryDelay / 1000)}s`);
                await delay(retryDelay);
                retryDelay = Math.min(retryDelay * 2, maxConnectRetryDelay);
            }
        }
    }
    configureAccessory(accessory) {
        this.log.info(`Configuring cached accessory ${accessory.UUID} ${accessory.displayName}`);
        this.log.debug('%j', accessory);
        this.homebridgeAccessories[accessory.UUID] = accessory;
    }
    async connectToApi() {
        const hatchBabyApi = this.config.email && this.config.password
            ? new HatchBabyApi(this.config)
            : undefined, { restPluses, restMinis, restores, restoreIots, restIots, restIotPluses, restoreV4s, restoreV5s, restBabies, } = hatchBabyApi
            ? await hatchBabyApi.getDevices()
            : {
                restPluses: [],
                restMinis: [],
                restores: [],
                restIots: [],
                restIotPluses: [],
                restoreIots: [],
                restoreV4s: [],
                restoreV5s: [],
                restBabies: [],
            }, { api } = this, cachedAccessoryIds = Object.keys(this.homebridgeAccessories), platformAccessories = [], activeAccessoryIds = [], debugPrefix = isTestHomebridge ? 'TEST ' : '', devices = [
            ...restPluses,
            ...restMinis,
            ...restIots,
            ...restIotPluses,
            ...restores,
            ...restoreIots,
            ...restoreV4s,
            ...restoreV5s,
            ...restBabies,
        ];
        this.log.info('Configuring Hatch Devices:');
        if (devices.length) {
            const countByModel = devices.reduce((acc, device) => {
                const model = device.model;
                acc[model] = (acc[model] || 0) + 1;
                return acc;
            }, {});
            Object.entries(countByModel).forEach(([model, count]) => {
                this.log.info(`  ${model}: ${count}`);
            });
        }
        else {
            this.log.info('  No supported devices found');
        }
        devices.forEach((device) => {
            const id = device.id, uuid = hap.uuid.generate(debugPrefix + 'white-noise:' + id), displayName = debugPrefix + device.name, createHomebridgeAccessory = () => {
                const accessory = new api.platformAccessory(displayName, uuid, device instanceof RestMini
                    ? this.config.accessoryType === 'light'
                        ? hap.Categories.LIGHTBULB
                        : hap.Categories.FAN
                    : hap.Categories.LIGHTBULB);
                this.log.info(`Adding new Hatch ${device.model} - ${displayName}`);
                platformAccessories.push(accessory);
                return accessory;
            }, homebridgeAccessory = this.homebridgeAccessories[uuid] || createHomebridgeAccessory();
            if (device instanceof RestMini) {
                new WhiteNoiseMachineAccessory(device, homebridgeAccessory, {
                    accessoryType: this.config.accessoryType,
                    defaultVolume: this.config.defaultVolume,
                });
            }
            else if (device instanceof RestBaby) {
                new RestBabyAccessory(device, homebridgeAccessory);
            }
            else if (device instanceof Restore || device instanceof RestIot) {
                new RestoreAccessory(device, homebridgeAccessory);
            }
            else if ('onBrightness' in device) {
                new LightAndSoundMachineAccessory(device, homebridgeAccessory);
            }
            else {
                new SoundMachineAccessory(device, homebridgeAccessory);
            }
            this.homebridgeAccessories[uuid] = homebridgeAccessory;
            activeAccessoryIds.push(uuid);
        });
        if (platformAccessories.length) {
            api.registerPlatformAccessories(pluginName, platformName, platformAccessories);
        }
        const staleAccessories = cachedAccessoryIds
            .filter((cachedId) => !activeAccessoryIds.includes(cachedId))
            .map((id) => this.homebridgeAccessories[id]);
        staleAccessories.forEach((staleAccessory) => {
            this.log.info(`Removing stale cached accessory ${staleAccessory.UUID} ${staleAccessory.displayName}`);
        });
        if (staleAccessories.length) {
            this.api.unregisterPlatformAccessories(pluginName, platformName, staleAccessories);
        }
    }
}
