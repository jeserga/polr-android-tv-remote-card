# PoLR Android TV Remote

A Lovelace remote for the
[Android TV Remote](https://www.home-assistant.io/integrations/androidtv_remote/)
integration — with live state, an app launcher, and a visual editor.

<p align="center">
  <img width="380" src="images/card.png" alt="The card: now-playing header, d-pad, navigation, transport and volume rows, a text field and an app launcher">
</p>

The integration gives every TV two entities: a `remote` and a `media_player`.
This card uses both — pairing them automatically by device — so it can show
whether the set is on and what app is running, rather than firing commands blind.

- Three pad styles: buttons, d-pad, touchpad
- Now-playing header, power, transport and volume, reflecting real state and
  hiding what the device does not support
- An app launcher you configure in the UI, with six bundled brand logos
- Type into search boxes on the TV instead of pecking with the d-pad
- Hold to repeat, or forward real Android key-down/key-up events on HA 2026.9+
- Haptics, full keyboard and screen-reader support
- Any button can be pointed at any Home Assistant action

## Installation

### Jellyfin playback and soundbar controls (2.5.0)

With the companion `tv_guide` 1.2 integration and `context_entity` configured, the remote adds the current Jellyfin title, elapsed/remaining time, duration, a one-second seek slider and an `hh:mm:ss` field. Seeking sends the expected item identity so a late gesture cannot move a different episode. Progress freezes when paused or stale. The Android TV 0.19.10 pause workaround briefly resumes playback before restoring pause; the displayed position is the confirmed result.

The soundbar section shows confirmed power and volume, available power actions and an optional persistent “Reactivate if it sleeps” switch. Controls follow backend capabilities. On the verified Xiaomi P1/Hisense HS2100 installation, HDMI ARC wake works; independent shutdown and bass/treble adjustment require the soundbar remote. The TV may take about a minute to refresh CEC power. An inactive HDMI output stays eligible for manual wake even if its cached power report is still on. Enabling recovery does not prevent the TV from sleeping.

### HACS

[![Open your Home Assistant instance and open a repository inside the Home Assistant Community Store.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?repository=polr-android-tv-remote-card&category=Lovelace&owner=jeserga)

HACS → ⋮ → **Custom repositories** → paste this repository's URL → **Lovelace**
→ install.

### Manually

Copy `dist/polr-android-tv-remote-card.js` into `<config>/www/` and add it as a
dashboard resource under Settings → Dashboards → ⋮ → Resources.

## Setting it up

**Use the visual editor.** Add the card, pick your remote entity, and everything
else has a control: which sections appear, which pad, which transport buttons,
what each app tile launches, and what power and volume do. The editor is
organised in the same order as the card — Header, Pad, Playback, Volume, Apps,
Text input, Advanced — so what you are changing is where you expect it.

Everything below documents the YAML the editor writes, for anyone who would
rather edit it directly or wants to see what a setting maps to. The only
required key is `entity`:

```yaml
type: custom:polr-android-tv-remote-card
entity: remote.living_room_tv
```

### Options

| Option                | Default  | Description                                                             |
| --------------------- | -------- | ----------------------------------------------------------------------- |
| `entity`              | required | A `remote` entity from the Android TV Remote integration.               |
| `name`                | entity   | Header title.                                                           |
| `show_header`         | `true`   | Now-playing tile with power.                                            |
| `show_power`          | `true`   | Power button — in the header, or in the back/home/menu row without one. |
| `show_nav`            | `true`   | The pad itself.                                                         |
| `pad`                 | buttons  | `buttons`, `dpad` or `touchpad`.                                        |
| `show_transport`      | `true`   | Previous, rewind, play-pause, fast-forward, next.                       |
| `transport_buttons`   | all five | Which of those to draw; they always render in playback order.           |
| `show_volume`         | `true`   | Volume down / mute / up, plus a level bar where there is one.           |
| `volume_entity`       | player   | What the volume buttons drive. See [Volume](#volume).                   |
| `volume_step`         | unset    | UI adjustment step in percentage points. Target mode requires an audio entity supporting `volume_set`. |
| `show_text_input`     | `false`  | Type on the TV. See [Text input](#text-input).                          |
| `show_apps`           | `true`   | The app launcher.                                                       |
| `apps_label`          | `Apps`   | Heading above the built-in launcher.                                    |
| `apps`                | `[]`     | See [Apps](#apps).                                                      |
| `sections`            | `[]`     | Your own rows of buttons. See [Sections](#sections).                    |
| `app_columns`         | `5`      | Most app buttons on one row before wrapping.                            |
| `show_section_labels` | `false`  | Small headings above sections.                                          |
| `hold_mode`           | `repeat` | `repeat`, `native` (HA 2026.9+) or `none`. See [Holding buttons](#holding-buttons). |
| `native_hold_buttons` | safe keys | Keys forwarded in native mode. See [Holding buttons](#holding-buttons). |
| `native_touch_hold_delay_ms` | `1000` | Touch/pen native-hold threshold, from 750 to 2000ms. |
| `hold_repeat`         | —        | Legacy boolean; still accepted as `repeat` / `none`.                    |
| `haptics`             | `true`   | Haptic feedback (Companion app only).                                   |
| `overrides`           | `{}`     | See [Pointing buttons elsewhere](#pointing-buttons-elsewhere).          |

The back/home/menu row is always drawn.

### Apps

Add apps in the editor: pick from the six bundled brands, capture whatever is
playing on the TV right now, or build one by hand. Each has an optional `name`,
`icon` and `color`, plus an `action`:

```yaml
apps:
  - name: Netflix
    icon: brand:netflix
    action: { action: activity, activity: https://www.netflix.com/title }
```

`icon` takes an MDI name (`mdi:plex`), a bundled logo (`brand:netflix`,
`brand:disneyplus`, `brand:hbomax`, `brand:hulu`, `brand:prime`,
`brand:youtube`), or an image path or URL.

| `action`   | Fields                      | What it does                                                            |
| ---------- | --------------------------- | ----------------------------------------------------------------------- |
| `activity` | `activity`                  | `remote.turn_on` with an app name from the integration, or a deep link. |
| `app`      | `app_id`                    | `media_player.play_media` with an Android package id.                   |
| `key`      | `key`                       | `remote.send_command` with a raw key code.                              |
| any HA action | — | `perform-action`, `navigate`, `url`, `toggle`, `more-info`, `none` — the same vocabulary as [button overrides](#pointing-buttons-elsewhere), edited with HA's own interactions control. |

Buttons stay the same size whatever the app count, and wrap after
`app_columns`.

### Sections

The app launcher is built in. Beyond it you can declare your own named rows of
buttons — for the things around the TV that the remote has no concept of.

A button takes the same `name`, `icon`, `color` and `action` as an app, plus an
optional **`entity`**: name one and the tile lights up while that entity is on,
using the same colour the header does. Name none and the tile is simply never
lit — the card will not claim to know a state it cannot see.

A real example. Turning this home theatre on is four controls: a hub activity, a
projector, a soundbar reachable only over IR, and the streamer itself. The
activity fires all of them, but IR is one-way, so a device can miss the command
or already be on and get toggled off — the tiles show which.

```yaml
show_section_labels: true
sections:
  - name: Home theater
    buttons:
      - name: Movie mode
        icon: mdi:theater
        entity: select.media_room_baton_activity   # lit unless the activity is "Off"
        action:
          action: service
          service: select.select_option
          target: { entity_id: select.media_room_baton_activity }
          data: { option: Google TV }

      - name: Projector
        icon: mdi:projector
        entity: media_player.projector_lsp9
        action: { action: service, service: media_player.toggle, target: { entity_id: media_player.projector_lsp9 } }

      - name: Soundbar          # IR only: no entity, so never lit
        icon: mdi:soundbar
        action:
          action: service
          service: remote.send_command
          data: { entity_id: remote.media_room_baton_remote, device: "3", command: 26 }
```

| Key       | Description                                                       |
| --------- | ----------------------------------------------------------------- |
| `name`    | Row heading. Shown only when `show_section_labels` is on.         |
| `columns` | Buttons per row. Defaults to `app_columns`.                       |
| `buttons` | Tiles, each as above plus an optional `entity`.                   |

A tile is lit unless its entity reads `off`, `unavailable`, `unknown`, `idle`,
`standby` or `none` — compared case-insensitively, which is what makes a `select`
work: its state is the literal option name, so `Off` is off and `Google TV` is on.

Sections render in the order you declare them, above the app launcher. A section
whose buttons are all malformed is dropped rather than drawn empty.

### Pointing buttons elsewhere

Any button can be given Home Assistant's standard **interactions** — the same
tap / hold / double-tap config the tile card uses, with the full action
vocabulary (`perform-action`, `more-info`, `navigate`, `url`, `toggle`, `none`).
The editor has HA's own interactions selector for **power** and the three volume
buttons, which are the ones people actually redirect; the rest are YAML.

```yaml
overrides:
  power:
    tap_action:
      action: perform-action
      perform_action: remote.send_command
      data:
        command: power
        entity_id: remote.living_room_rf
    hold_action:
      action: more-info
```

Two shorthands are accepted. A bare entity id, for anything that can simply be
pressed — `button`, `input_button`, `script`, `scene` or `automation`:

```yaml
overrides:
  power: button.blaster_power
```

…and a plain service call, which becomes the tap action:

```yaml
overrides:
  home: { service: script.tv_home }
```

Valid buttons: `up`, `down`, `left`, `right`, `center`, `power`, `home`, `back`,
`menu`, `favorite`, `volume_up`, `volume_down`, `volume_mute`, `play_pause`,
`next`, `previous`, `rewind`, `fast_forward`. `favorite` appears only when it
has an override.

Worth knowing:

- **Power** toggles when it has no override, choosing `turn_on` or `turn_off`
  from the current state. With one, it always performs your action — which is
  what a blaster sending a single toggle code needs.
- Any explicit override replaces native hold on that button. A
  **`hold_action` replaces hold-to-repeat** as well; one physical gesture has
  one owner.
- A **`double_tap_action` delays every tap** on that button by 250ms, because a
  tap is not known to be single until the window passes. Neither is wired unless
  you configure it.

### Holding buttons

The default remains backward-compatible repeated taps. Native mode instead
forwards the physical press and release as the command prefixes introduced by
the Android TV Remote integration in Home Assistant 2026.9:

```yaml
hold_mode: native
native_touch_hold_delay_ms: 1000
native_hold_buttons:
  - up
  - down
  - left
  - right
  - center
  - home
  - back
  - menu
  - previous
  - rewind
  - fast_forward
  - next
  - volume_up
  - volume_down
```

A quick tap sends one ordinary `SHORT` command. A touch or pen native hold
begins only after 1000ms by default (configurable from 750 to 2000ms); mouse and
keyboard use 750ms. It then keeps the Android key down until the finger or key
is released, so apps can accelerate seeking or scrolling exactly as with the
physical remote. Every command uses zero service delay and valid rapid taps are
queued in order rather than collapsed.

Release is caught on the button, the window, native touch end, pointer-capture
loss, cancellation, focus or visibility loss, page removal, and a 15-second
safety watchdog. A new contact also closes any older incomplete contact before
it begins. Power, mute, play/pause and favourite are intentionally excluded
because they toggle state or run arbitrary actions.

The `touchpad` continues to emit short swipe actions. Use `buttons` or `dpad`
when native directional holds are wanted.

### Volume

The volume buttons always work — worst case they send key codes. Whether you can
*see* the volume is another matter: `androidtv_remote` only reports a level when
the TV itself handles the audio. Hand the sound to a soundbar over ARC and there
is no level and no mute flag, so the card shows three buttons and nothing else
rather than inventing a bar. Mute then falls back to the `MUTE` key, which is a
real toggle, instead of `media_player.volume_mute`, which is absolute and would
mute every time.

If a soundbar or receiver exposes a media player, point the card at it:

```yaml
volume_entity: media_player.living_room_soundbar
```

With `tv_guide` 1.7.0 or later, `media_player.tv_salon_audio` supports absolute target requests through Home Assistant's standard `media_player.volume_set` service. Set `volume_step: 1` for one percentage point per UI adjustment. The server owns a single replaceable target per TV, serializes isolated volume pulses and confirms their result from HDMI CEC reports after release. The card shows the selected target immediately, plus “Aplicando…” and the actual current volume separately. Acknowledging a service call does not confirm the physical result. New targets replace earlier ones, including direction changes while moving. There is no one-point success tolerance. Leaving or reconnecting the card does not replay or duplicate the server operation. Explicit volume action overrides retain their behavior. Power-off scheduling remains at the bottom of the remote.

If volume goes through an **IR bridge**, there is usually no media player at all
— instead you get one pressable entity per command. A Sofabaton X1S, for
instance, exposes `button.<name>_volume_up`, `_volume_down` and `_volume_mute`:

```yaml
overrides:
  volume_up: button.media_room_baton_volume_up
  volume_down: button.media_room_baton_volume_down
  volume_mute: button.media_room_baton_volume_mute
```

### Text input

`show_text_input: true` adds a field that types on the TV, which beats entering
a search query with the d-pad. Two caveats, and the card can detect neither, so
it fails silently rather than showing a false error:

- Text only lands while a text field is **focused on the TV**.
- The device's config entry needs **Enable IME** turned on.

Test it from Developer Tools → Actions with a search box open on the TV:

```yaml
action: remote.send_command
target: { entity_id: remote.living_room_tv }
data: { command: "text:the bear" }
```

### Scrolling on mobile

Remote buttons and the touchpad claim a direct touch immediately. This makes
key input more reliable in Android WebView and guarantees the matching release;
start a dashboard scroll from the app grid, a header or the card gutters
instead. App tiles remain scroll-friendly and cancel if the finger moves. Hover
paint is restricted to real mouse-like pointers, so a touched key cannot remain
visually selected on Android.

### What the integration does not support

Worth knowing, because it shapes the card:

- **No app discovery.** The media player has no `source_list` and no
  `select_source`, and nothing enumerates what is installed on the TV. The one
  runtime signal is the app on screen right now — the editor offers to capture
  that, which is the easiest way to learn a package id.
- **Android volume is step based.** The protocol has no absolute `volume_set`. The default level bar is read-only; the `tv_guide` audio entity implements `volume_set` with server-side regulation and physical confirmation — see [Volume](#volume).
- **No media title or artwork.** Only the app name is reported.

## Migrating

**Nothing to do.** Old configs are translated on load, and the six brand
shortcuts launch exactly what they launched before. Opening the visual editor
rewrites the config; if you never open it, your YAML stays as it is and keeps
working.

| Old                                       | Now                                            |
| ----------------------------------------- | ---------------------------------------------- |
| `entity_id:`                              | `entity:`                                      |
| `remote: default` / `touch` / `dpad`      | `pad: buttons` / `touchpad` / `dpad`           |
| `volume: false`                           | `show_volume: false`                           |
| `apps: [netflix]`                         | An app entry with `brand:netflix` and its link |
| `apps: [{icon, url}]`                     | `action: {action: activity, activity: url}`    |
| `apps: [{icon, service, data}]`           | `action: {action: service, …}`                 |
| `up:`, `power:`, `favorite:` …            | `overrides: {up: …}`                           |
| `volumeup:`, `volumedown:`, `volumemute:` | `overrides: {volume_up: …}` etc.               |
| `showRemote` / `showApps` / `showVolume`  | `show_nav` / `show_apps` / `show_volume`       |
| `showMedia` / `showURLSearch`             | `show_transport` / `show_text_input`           |
| `media_controls`                          | `transport_buttons`                            |
| `showBasic`                               | dropped — back/home/menu is always drawn       |

The pad is now purely directional. The old default layout packed power, home,
back and favourite into the corners of the 3×3 grid; those live in the header
and the back/home/menu row instead.

Three old bugs are fixed rather than reproduced, so behaviour differs slightly:

- **Power works without an override.** It previously did nothing at all unless
  you gave it one.
- **The favourite button no longer crashes** when pressed unconfigured. It now
  appears only when it has an override.
- **An unrecognised app name no longer breaks the card.** It is treated as an
  activity, with a console warning.

## Development

```bash
npm install
npm run watch        # rebuild on save
npm test             # config migration, actions and the device layer
npm run typecheck
npm run shots        # render in a real browser; screenshots and behaviour checks
npm run lint:exports # exports nothing imports
```

`test/harness/` renders the built bundle against a stubbed `hass` outside Home
Assistant, covering states that are awkward to reach in a live instance —
unavailable, no paired player, reduced `supported_features`. `npm run shots`
screenshots them in light and dark and fails on any console error, on a tap that
does not fire, on a scroll that does, and on a control that is unlabelled or
unreachable by keyboard.


## Shared TV guide (2.3.0)

An optional `context_entity` on the remote header displays the app or observed tuner channel. The companion `polr-tv-guide-card` uses the authenticated `tv_guide` integration for current/next programmes, shared channel favourites, an observed channel selector and a searchable TV/radio catalogue. The full mode adds a desktop timetable and mobile agenda; programme times use Europe/Madrid, including DST.

## Scheduled TV power (2.6.0)

When `context_entity` points at the companion `tv_guide` integration, the remote includes a scheduled shutdown section. It accepts an hours, minutes and seconds duration or an exact Madrid date and time, displays the shutdown time and countdown, and lets you replace or cancel the schedule. The “Al terminar lo que se reproduce” button asks Home Assistant for a fixed estimate from a fresh, identified playback session; playback changes after scheduling do not move the deadline. The TV warning appears through the companion Android reader in the last minute, with cancellation in the remote.

The same section has an inactivity switch. On the tested Xiaomi TV, the supported native option is 24 hours; the backend saves the previous value and restores it when disabled. The card displays the effective duration and any pending or failed change. These controls require `tv_guide` 1.3.0 and reader APK 1.1.0; cards without that context continue to render as before.

```yaml
type: custom:polr-android-tv-remote-card
entity: remote.tv_salon
context_entity: sensor.tv_salon_contexto
```

```yaml
type: custom:polr-tv-guide-card
entity: sensor.tv_salon_contexto
compact: true
guide_path: /mando-tv/guia
```

Use `compact: false` in the separate guide view. The backend integration is required for guide data and services. Empty EPG coverage is shown explicitly; selecting a channel wakes and opens TV through the backend. Favourites belong to the household and persist on the server.

Guide browser checks: `PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium node test/harness/guide-shoot.mjs`. They cover accent-insensitive search, shared favourites, observed selection, dialogue focus/Escape, responsive layout, labelled controls and bounded failure recovery. The existing remote gesture harness remains in `npm run shots`.

## Home, Jellyfin and private TV history (2.4.0)

This installation adds three cards backed by the `tv_guide` 1.1.0 enhanced runtime: `custom:polr-home-summary-card`, `custom:polr-jellyfin-card` and `custom:polr-tv-history-card`. The home card uses the living-room lamp, TV and AEMET entities. Jellyfin prompts for playback from the beginning or the saved position and keeps credentials on the server. History requires `user_id` in the card configuration and a matching `history_user_id` in the integration; the server enforces access independently of dashboard visibility.

For the existing remote, configure `volume_entity: media_player.tv_salon_audio`, `context_entity: sensor.tv_salon_contexto` and `audited_control: true`. Navigation and text commands then use the integration's private audit service. Volume comes from Android's active output, including HDMI ARC when available. The mute icon now shows the action: mute while sound is on and restore sound while muted.

Run `bun run build`, `bun run test` and `bun run lint:exports` before publishing. The enhanced cards are designed for mobile layouts with 44-pixel controls; weather and playback metadata retain explicit unknown states.

## Children's YouTube favorites (2.7.0)

With the local `tv_guide` 1.4.0 integration, a section tile may call `tv_guide.youtube_kids_play` with `data: {favorite_id: luli_pampin}` or `sunny_bunnies` and an optional `entry_id`. The backend verifies the child's profile and current app, serializes requests, and confirms actual playback. Set `context_entity` to the integration's context sensor to display shared progress/errors and disable both YouTube favorites while a request is running. The home summary card also includes the Luli Pampín shortcut beside Bluey and Television, with a three-column layout suitable for narrow mobile screens. Video selection and profile recognition are managed by the integration, rather than hardcoded remote key sequences.


## Luli Pampín playlist menu (2.8.0)

With `tv_guide` 1.5.0, the Luli favorite and home shortcut open a shared dialog with shuffle and video selection. The integration provides the thirty ranked videos and their individual YouTube links through `tv_guide/youtube_playlist`. Selecting a video calls `tv_guide.youtube_playlist_play` with that `video_id`; shuffle omits it. The chosen clip starts first, followed by the remaining twenty-nine without repeats. Both cards show shared preparation status and disable duplicate requests; the dialog also displays queue progress and failures. The existing `youtube_kids_play` Luli tile configuration continues to work. `bun run shots:luli` verifies real touch activation, ranked links, both service calls, focus restoration, responsive layouts, Sunny and concurrent manual navigation.

## Sunny Bunnies playlist menu (2.9.0)

With `tv_guide` 1.6.0, the Sunny favorite opens the same menu with its fifty most popular videos from the official Spanish channel. Both favorites use Carmen María Hernández Trillo. The dialog requests the chosen catalog using `favorite_id`; Sunny playback includes `favorite_id: sunny_bunnies`, while existing Luli calls keep their default. Selecting one starts it first and shuffles the remaining forty-nine without repeats. Queue progress is shown for the matching favorite. `bun run shots:luli` covers both ranked lists, both shuffle/selection calls and manual navigation during a pending request.

## Home channel shortcuts (2.9.2)

The home TV card accepts `channel_shortcuts` with a display name, a stable `channel_key` from `tv_guide/catalog` and an optional MDI icon or image URL. Each button calls `tv_guide.tune_channel`, which wakes the TV if needed, opens live television and confirms the requested channel. Buttons remain available while the TV is off and are disabled while tuning or when the integration context is missing. The shortcut grid adapts to the card width.

```yaml
type: custom:polr-home-summary-card
channel_shortcuts:
  - name: Boing
    channel_key: 9d52d83c6d074b33bf95871d
    icon: /local/tv-remote/icons/boing.svg?v=20261009
```

Use the key from your own TV catalog when configuring another installation. `bun run shots:home` verifies both remote and home buttons, tuning while off, duplicate-request blocking, missing context, errors and mobile/desktop layouts.

## Paired lights on the home summary (2.12.0)

Add `light_panels` to `custom:polr-home-summary-card` to place two lights below the TV in the home grid. An existing light group receives joint actions. An input boolean selects joint or individual control across clients. In individual mode each browser chooses its own panel. Presets send only the requested color temperature, so applying one turns on the target at its stored brightness. Set `kelvin_step` to the device's reporting increment if it rounds temperatures to evenly spaced values starting at its minimum.

```yaml
type: custom:polr-home-summary-card
light_panels:
  title: Paneles del salón
  group: light.living_room_pair
  lock: input_boolean.adjust_together
  panels:
    - {entity: light.ceiling_a, name: Panel 1}
    - {entity: light.ceiling_b, name: Panel 2}
  kelvin_step: 38
  presets:
    - {name: Cálido, kelvin: 4000}
    - {name: Neutra, kelvin: 4900}
    - {name: Día / Fría, kelvin: 5500}
```
