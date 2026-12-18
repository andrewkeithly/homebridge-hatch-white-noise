# homebridge-hatch-white-noise

Puts a **Hatch Rest Mini** in Apple Home as one simple control:

| Home app | Rest Mini |
| --- | --- |
| Turn on | Plays **White Noise** (always, even if another sound was picked in the Hatch app) |
| Slider (fan speed, or light brightness) | **Volume**, 0–100% |
| Turn off / slider to 0 | Stops the sound |

If you turn it on while the volume is 0, it starts at `defaultVolume` (30% unless you change it).
Moving the slider while it's off starts White Noise at that volume.

Any other Hatch Wi-Fi models on the same account (Rest+, Rest 2nd Gen, Restore, …) behave exactly as in the original plugin.

This is a fork of [homebridge-hatch-baby-rest](https://github.com/dgreif/homebridge-hatch-baby-rest) v6.3.0 by Dusty Greif (MIT). Only the Rest Mini accessory and the plugin/platform names were changed, so it can be installed alongside or instead of the original without clashing.

## Install (Homebridge Raspberry Pi image)

1. In the Homebridge UI (http://homebridge.local:8581) open the **⋮ menu → Terminal** and run:

   ```bash
   npm --prefix /var/lib/homebridge install https://github.com/andrewkeithly/homebridge-hatch-white-noise/archive/refs/heads/main.tar.gz
   ```

2. Add the platform to your config (**Settings → JSON Config**, inside `"platforms": [ … ]`), or use the plugin's **Settings** button on the Plugins page:

   ```json
   {
     "platform": "HatchWhiteNoise",
     "email": "you@example.com",
     "password": "your-hatch-password",
     "accessoryType": "fan",
     "defaultVolume": 30
   }
   ```

3. Remove the original plugin so the Mini doesn't appear twice: on the **Plugins** page, open **homebridge-hatch-baby-rest**'s menu → **Uninstall** (say yes to removing its config). Or keep it installed and just delete its `HatchBabyRest` platform block.
4. Restart Homebridge. The Mini shows up in Home as a new accessory; put it in the right room and re-add it to any scenes/automations that used the old one.

To update later, run the same command from step 1 again and restart Homebridge.

## Options

| Option | Default | Notes |
| --- | --- | --- |
| `email`, `password` | — | Your Hatch app login |
| `accessoryType` | `fan` | `fan` or `light`. A light gets switched off by "Hey Siri, turn off all the lights" and light scenes, so fan is usually better. |
| `defaultVolume` | `30` | Volume used when you turn it on and the Mini's volume was 0 |
| `debug` | `false` | Extra logging for unsupported products |
