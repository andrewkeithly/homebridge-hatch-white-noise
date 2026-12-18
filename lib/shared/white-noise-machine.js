import { hap } from "./hap.js";
import { filter, map } from 'rxjs/operators';
import { BaseAccessory } from "./base-accessory.js";
import { RestMiniAudioTrack } from "./hatch-sleep-types.js";
import { convertFromPercentage } from "../plugin/iot-device.js";
import { logInfo } from "./util.js";
/**
 * Rest Mini as a single control in Apple Home:
 *   On/Off  -> White Noise playing / stopped
 *   Slider  -> volume (0-100%)
 *
 * accessoryType "fan" (default) shows a fan tile with a speed slider.
 * accessoryType "light" shows a dimmable light tile with a brightness slider.
 */
export class WhiteNoiseMachineAccessory extends BaseAccessory {
    constructor(device, accessory, options = {}) {
        super(device, accessory);
        const { Service, Characteristic } = hap, useLight = options.accessoryType === 'light', defaultVolume = clampVolume(options.defaultVolume ?? 30), track = options.track ?? RestMiniAudioTrack.WhiteNoise, ServiceType = useLight ? Service.Lightbulb : Service.Fan, LevelCharacteristic = useLight
            ? Characteristic.Brightness
            : Characteristic.RotationSpeed;
        // Drop services this accessory may have from an earlier accessoryType
        for (const staleType of [Service.Speaker, Service.Fan, Service.Lightbulb]) {
            if (staleType === ServiceType) {
                continue;
            }
            const stale = accessory.getService(staleType);
            if (stale) {
                accessory.removeService(stale);
            }
        }
        const service = this.getService(ServiceType);
        // currentVolume is updated as soon as HomeKit asks for a new level, so
        // an On=true that arrives right after a level change (Siri sends both)
        // doesn't restart the track at the old volume.
        let currentVolume = 0, playing = false, currentTrack = 0, 
        // While a volume change is in flight the device can still report the
        // old volume; don't echo that back to HomeKit, or the slider jumps back
        pendingVolume = undefined, pendingUntil = 0;
        device.onVolume.subscribe((volume) => {
            if (pendingVolume !== undefined && Date.now() < pendingUntil) {
                if (Math.abs(volume - pendingVolume) <= 1) {
                    pendingVolume = undefined;
                    currentVolume = volume;
                }
                return;
            }
            pendingVolume = undefined;
            currentVolume = volume;
        });
        device.onAudioPlaying.subscribe((isPlaying) => {
            playing = isPlaying;
        });
        device.onAudioTrack.subscribe((audioTrack) => {
            currentTrack = audioTrack;
        });
        const requestVolume = (volume) => {
            currentVolume = volume;
            pendingVolume = volume;
            pendingUntil = Date.now() + 10000;
        };
        const startWhiteNoise = (volume) => {
            requestVolume(volume);
            playing = true;
            currentTrack = track;
            logInfo(`${device.name}: playing White Noise at ${volume}%`);
            device.update({
                current: {
                    playing: 'remote',
                    step: 1,
                    sound: {
                        id: track,
                        until: 'indefinite',
                        v: convertFromPercentage(volume),
                    },
                },
            });
        };
        this.registerCharacteristic(service.getCharacteristic(Characteristic.On), device.onAudioPlaying, (on) => {
            if (!on) {
                if (playing) {
                    logInfo(`${device.name}: stopping audio`);
                    device.setAudioPlaying(false);
                }
                return;
            }
            if (playing && currentTrack === track && currentVolume > 0) {
                // Already playing White Noise (e.g. Siri re-sending On with a
                // level change) - nothing to do
                return;
            }
            // Select White Noise, even if another track was playing from the
            // Hatch app
            startWhiteNoise(currentVolume > 0 ? currentVolume : defaultVolume);
        });
        this.registerCharacteristic(service.getCharacteristic(LevelCharacteristic), device.onVolume.pipe(filter(() => pendingVolume === undefined || Date.now() >= pendingUntil), map(clampVolume)), (level) => {
            const volume = clampVolume(level);
            if (volume === 0) {
                // HomeKit sends On=false alongside a 0 level, which stops audio
                return;
            }
            if (playing) {
                requestVolume(volume);
                device.setVolume(volume);
            }
            else {
                startWhiteNoise(volume);
            }
        });
        service
            .getCharacteristic(LevelCharacteristic)
            .setProps({ minValue: 0, maxValue: 100, minStep: 1 });
    }
}
function clampVolume(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) {
        return 0;
    }
    return Math.max(0, Math.min(100, Math.round(number)));
}
