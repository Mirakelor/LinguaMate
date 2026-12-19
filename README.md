# LinguaMate

Momo is a raccoon who helps you practise a language through conversation. The app interface is in English. On first launch, choose your native language for translations and the language you want to learn for conversations. Both can be changed later in **Settings → Your profile**.

Each learning language has its own conversations, library, reviews and progress. Personal memories and interests carry over. In **Settings → Meet Momo**, choose a voice or enter a custom voice ID, adjust speed and volume, then select **Save changes**. Voice changes apply to the next call.

## Packaged builds

Download a package from [Releases](https://github.com/Mirakelor/LinguaMate/releases). Verify the file against `SHA256SUMS.txt`. Each package includes a local Python service and the interface. There is no web deployment. For live calls, enter your own provider keys in **Settings → On this device**, then quit and reopen. Desktop uses the system credential store and Android uses Android Keystore. Linux needs an unlocked keyring. Source checkouts use the local environment instead.

- macOS builds use local ad hoc signing. The DMG has no Apple notarization. The Windows NSIS installer has no publisher signature. Linux builds include an AppImage and a Debian package.
- Android builds are debug APKs for ARM64 and x86-64, Android 8 or newer. A new debug signing key may require removing the previous build before updating. Back up your profile first. Store distribution requires a persistent signing key.
- On Android, use **More** for the remaining pages. Allow notifications under **Check-ins** to enable background invitations. Android schedules these jobs and may delay them. Leaving the activity ends a call. The floating companion, screen sharing and start at login are desktop features.

## Run from source

Run `npm start` from the project root. On a configured Mac, you can also build the development launcher and double-click **LinguaMate.app** in this folder. Keep it with the project and its dependencies.

For a new checkout, install Python 3.13, uv and a recent Node.js release with npm. Run the following in the project folder.

```sh
uv sync --locked
npm ci
npm start
```

If npm skipped Electron's installation script and the runtime is missing, run `node node_modules/electron/install.js`. To rebuild the macOS launcher, install the Xcode command line tools and run `npm run launcher`.

## Configure services

For a fresh setup, copy `.env.example` to `.env` only if the latter is absent. Keep it private. Restart the app after changing keys.

- `MOSS_API_KEY` enables MOSS Live 1.1 and the default text model. With no key, **Offline demo** runs sample conversations in a separate database. Demo pronunciation practice uses the microphone and returns sample scores.
- `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` configure speech assessment. Use the region of your Speech resource, such as `eastasia`. Under **Settings → Privacy**, select **Send short clips to Azure Speech for scoring** and **Save changes**. This is off by default.
- To use another compatible text service, set `TEXT_BASE_URL`, `TEXT_API_KEY` and `TEXT_MODEL` together. Optionally set `EMBED_MODEL` for memory retrieval with the same service. Without embeddings, recall uses text overlap, confidence and recency.

## Use the companion

- Open **Companion** to type, start a call or interpret speech. Pick **Chat**, **Learn** or **Practice** and adjust the voice, level and feedback timing in **Settings**. Preview a live voice before saving. Enable adaptive coaching to adjust vocabulary and pace to recent performance. A call needs microphone access. Camera and screen sharing start only when you choose them.
- Click a word in a transcript for its meaning and usage. Select **Show translation** on a message to reveal its translation. Expand **Speaking notes → Word and sound scores** for individual pronunciation results.
- Save words, phrases and corrections to **Library**. Use **Review** for spaced repetition, **Pronunciation** for short read-aloud exercises and **Progress** to track your scores. Speech assessment accepts clear clips up to 30 seconds. Available metrics vary by language.
- Manage personal context and follow-ups in **Memories** and **Interests**. A weather city enables Open-Meteo. Automatic news searches send tracked topics to Google News. An optional imported calendar can block check-ins during busy events.
- Closing the main window stops the live call and leaves the desktop companion running. By default Momo can show up to two check-ins a day from 08:00 to 22:00 local time. Missed invitations increase the delay. Use the bell for **Do not disturb** or adjust the hours, frequency and invitation style in **Settings → Check-ins**. Voice invitations play aloud.
- Quit from **Settings** or press **Command–Q** on macOS to stop all background activity.

## Data and testing

The local service binds to loopback with a per-launch token. SQLite stores history, study records, preferences and any saved recordings without encryption in the app data directory. Live and demo data use `live.sqlite` and `demo.sqlite` respectively. Audio retention is off by default. Turning off memory leaves existing history in place.

Settings offers a readable JSON export without recordings or calendar data. The encrypted backup includes both and requires a passphrase. Restore replaces the current profile after confirmation. Erasing a profile leaves the other profile and service credentials intact. Use **Forget keys** to remove saved credentials.

Live requests may send speech, text, explicitly shared media and relevant personal context to the configured providers. Calls and background features can consume service quota. Do not share your local database or `.env`.

Run `npm run check` for TypeScript, Ruff and Vulture. Run `npm test` to build the UI and run the Python and Electron tests. The desktop tests require a graphical session and use isolated temporary profiles and simulated providers.

On macOS, `uv run python tests/live_smoke.py en fr` synthesizes short samples and sends them to the live providers using your quota. Omit the language codes for all samples. This requires the corresponding system voices. Synthetic speech cannot measure microphone quality, echo or long-term check-in timing.

The build workflow runs the test suite before packaging. Desktop smoke tests launch the unpacked bundle on hosted runners with disposable profiles. The Android job uses JDK 17 and Gradle 8.14.3, checks the APK signature and exercises onboarding, an offline call and settings on an emulator.

The manual **Developer ID** option is for macOS distribution. Configure the repository secrets `MAC_CSC_LINK` (base64 PKCS#12), `MAC_CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_TEAM_ID` and `APPLE_APP_SPECIFIC_PASSWORD` before selecting it. This sends the signed application to Apple for notarization, then checks the ticket and Gatekeeper assessment. Automatic builds never request those credentials.
