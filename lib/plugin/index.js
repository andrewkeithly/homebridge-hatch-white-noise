import { setHap } from "../shared/hap.js";
import { HatchBabyRestPlatform, platformName, pluginName } from "./platform.js";
export default function (homebridge) {
    setHap(homebridge.hap);
    homebridge.registerPlatform(pluginName, platformName, HatchBabyRestPlatform, true);
}
