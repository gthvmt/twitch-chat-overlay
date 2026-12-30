# anu_twitch_chat_overlay

Fork of [akhanubis/anu_twitch_chat_overlay](https://github.com/akhanubis/anu_twitch_chat_overlay).

## Differences from upstream

- **No iframe by default**: moves Twitch's own chat into the overlay instead of loading a second copy, also after raids and channel changes. Previously saved settings are kept. Opt out in the extension's options or per page with `?force_vod=false`.
- **Lower CPU usage**: skips rendering of off-screen messages and hides the page's own chat while the player covers it in fullscreen.
- **Emote modes**: `Full` (default) leaves emotes untouched, `Eco` limits how many are animated, `Static` freezes all of them.
- **Hotkey**: `Alt+C` toggles the overlay.
- **Auto-toggle on hidden chat** (opt-in): remembers per stream whether the overlay was on while Twitch's chat was hidden (fullscreen or collapsed) and restores that.
- **Smaller and simpler build**: [Bun](https://bun.sh) replaces npm, webpack and Babel, and there is one content script instead of two. Requires Firefox 79+.
- **Automatic releases**: every push to `master` publishes Chrome and Firefox builds.

## Install

If you have the original Anu Twitch Chat Overlay installed, toggle it off to avoid clashes. Then download the zip for your browser from the [latest release](https://github.com/gthvmt/twitch-chat-overlay/releases/latest).

**Chrome**
 1. Unzip `twitch_chat_overlay-chrome.zip` into a folder you'll keep.
 2. Open `chrome://extensions` and enable `Developer mode`.
 3. Click `Load unpacked` and select the folder.

**Firefox**
 1. Open `about:debugging#/runtime/this-firefox`.
 2. Click `Load Temporary Add-on` and select `twitch_chat_overlay-firefox.zip`, no need to unzip it.

Firefox removes temporary add-ons when it closes, so repeat this after a restart.

## Development

 1. Clone repo. Building requires [Bun](https://bun.sh) and `7z` in your `PATH`.
 2. `bun install`
 3. `bun run build`
 4. Load `dist/chrome` or `dist/firefox/manifest.json` as described above.
 5. After making changes, run `bun run build` again and click the extension's reload icon.

Run the tests with `bun test`.

Bugs? Suggestions? Feedback? If it also happens in the original extension, go to https://github.com/akhanubis/anu_twitch_chat_overlay/issues
