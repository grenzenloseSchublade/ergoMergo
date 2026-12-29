# ergoMergo

[Deutsch](README.md) · **English**

**Two taps and you're pedalling.** ergoMergo turns a Wahoo KICKR (or any FTMS
smart trainer) into a power-controlled ergometer, right in the browser: no Zwift,
no subscription, no account, no virtual world. Connect the trainer via Bluetooth,
pick a workout or a wattage, ride.

**Live:** https://grenzenloseschublade.github.io/ergoMergo/

![PWA](https://img.shields.io/badge/PWA-works%20offline-45c7d4) ![License](https://img.shields.io/badge/License-MIT-green) ![Backend](https://img.shields.io/badge/Backend-none-lightgrey)

> **The app is currently in German only.** The [short glossary](#finding-your-way-around-the-german-app)
> below covers the buttons you need. Would you use an English version? Please
> [open an issue](https://github.com/grenzenloseSchublade/ergoMergo/issues) and
> say so; English is welcome.

| | | | | |
|---|---|---|---|---|
| ![Start screen with training plan](docs/img/start.png) | ![Changing a planned session](docs/img/plan.png) | ![Ride screen](docs/img/fahrt.png) | ![Devices and sounds panel](docs/img/panel.png) | ![Ride history](docs/img/fahrten.png) |

![Ride screen in landscape](docs/img/quer.png)

## Why

If all you want is to ride structured watts, you don't need a 3D world, a monthly
fee or an account. What was missing was an app that drives the trainer like a
studio ergometer: target power, intervals, ± buttons on the handlebar, and an
analysis afterwards. ergoMergo is exactly that: a single static web app (vanilla
JS, Web Bluetooth/FTMS, no build step, no backend).

## Privacy

**The app doesn't send your data anywhere.** We run no server, and there are no
accounts, analytics, cookies or third-party libraries. Rides (including heart
rate), settings and workouts are stored only in the browser on your device. A
Content Security Policy restricts connections to the app's own address.

Everything works offline. When the device is online, the app only requests
`sw.js` to check for updates, never during a ride. As with any page view, GitHub
as the host sees the IP address and time. Backups and TCX exports are created only
when you ask for them, as files on your device.

An automated check runs before every release. Details:
[docs/sicherheit.md](docs/sicherheit.md) (in German). Please don't report
vulnerabilities as a public issue; use **Security → Report a vulnerability** in
this repository instead.

## Features

| Area | What's included |
|---|---|
| ERG control | Target power with smooth ramps, ± buttons (touch, keyboard, Zwift Click/Ride), emergency stop with protected resume |
| Training plan | Choose days, duration and goal; progressive weeks with an easy test week; start today's session with one tap; move, shorten, ease or skip sessions, with undo; optional fine-tuning |
| Workouts | Generated to fit your time (30/30 sprints, HIIT 40/20, VO2max 4×4, threshold, endurance, recovery), fixed-watt classics, FTP ramp test, `.zwo` import (off by default) |
| Ride screen | Live graph with workout profile, skip, go back or extend blocks, cadence targets, focus mode, picture-in-picture (experimental) |
| Cues | Countdown before each change, distinct sounds for harder and easier, spoken announcements (in German) |
| Devices | Trainer, heart rate strap, Zwift Click/Ride with freely assignable buttons |
| Analysis | Duration, average/max/normalized power, IF/TSS, heart rate, virtual distance, W/kg and best 1, 5 and 20 minutes (W/kg only if you enter your weight), time in zones, target vs. actual per block, weekly summary, TCX export |
| Platform | Installable PWA, works offline, demo mode without a trainer |

Intensities are based on your FTP. Without an FTP value, the app assumes 170 W.

## Tested with

| Device | Firmware/version |
|---|---|
| Wahoo KICKR CORE 2 | FW 3.5.37 |
| Zwift Ride (handlebar) | FC82 firmware (January 2025 or later) |
| Samsung phone, Chrome on Android | Primary target (phone on the handlebar) |
| Ubuntu laptop, Chrome | Secondary target |

Any FTMS trainer should work, since it is a standard protocol, but only the setup
above has been tested. **iOS is not supported**, because Safari has no Web
Bluetooth.

## Getting started

- **Android:** open the page in Chrome or install it as an app, select your
  trainer, ride. Do **not** pair the trainer in Android's Bluetooth settings
  first; that blocks the connection from the app.
- **Linux:** enable `chrome://flags/#enable-web-bluetooth`. If pairing fails, pair
  the trainer once with `bluetoothctl` (`pair` + `trust`).
- **Just looking?** Tap “Demo ansehen” on the start screen. No trainer needed.
- **Zwift Ride:** the left and right pads are separate Bluetooth devices. Pair one
  first, then add the other with “+ 2. Pad”.

**Remember devices (recommended).** Without this Chrome flag you have to select
your devices again after every launch:

1. Copy `chrome://flags/#enable-web-bluetooth-new-permissions-backend`.
2. Paste it into the address bar of a new tab in Chrome itself. The installed app
   has no address bar.
3. Set the highlighted entry from “Default” to “Enabled”.
4. Tap “Relaunch”, then pair your devices in ergoMergo once more.

### Finding your way around the German app

| In the app | Meaning |
|---|---|
| Demo ansehen | View the demo |
| Trainingsplan anlegen | Create a training plan |
| Nach FTP / Feste Watt / Eigene Programme | FTP-based / fixed-watt / your own workouts |
| Schwelle / Ausdauer / Regeneration | Threshold / endurance / recovery |
| Los | Go |
| STOPP / WEITER / Beenden | Stop / resume / end ride |
| Herzgurt / Lenker | Heart rate strap / handlebar controller |
| Letzte Fahrten | Recent rides |
| Einstellungen | Settings |
| Geräte → Tasten zuordnen | Devices → assign buttons |
| Sicherung | Backup |
| Speichern / Abbrechen / Löschen | Save / cancel / delete |

### Known limitations

- **App in the background:** Android often suspends the page after a short time.
  The trainer then stays at the last target power, and the missed time is only
  estimated. Open picture-in-picture (button at the top of the ride screen) before
  switching apps. That worked in our test, but the system has the final say.
- **Sounds and other media apps:** on Android, sounds and announcements may pause
  music or videos from other apps. You can turn off “Signaltöne” (sounds) and
  “Sprachansagen” (announcements) in the settings or during a ride under “⋯”. The
  app still briefly activates audio output when a ride starts.

## Development

```sh
python3 -m http.server 8000
# http://localhost:8000 (localhost is a secure context, so no HTTPS needed)
```

`?demo=vo2max` starts a demo ride without a trainer. The
[German README](README.md#entwicklung) covers tests, releases and diagnostics; the
[changelog](CHANGELOG.md) and the documents in `docs/` are also in German. Issues
and pull requests in English are welcome.

## License

MIT
