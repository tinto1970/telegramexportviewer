# Telegram Export Viewer

Browse the **JSON export** of your Telegram account (made with Telegram Desktop → *Settings → Advanced → Export Telegram data*) in an interface that looks and feels like Telegram Desktop.

Everything runs locally: a tiny HTTP server bound to `localhost` serves the export to an app-style browser window. Nothing is uploaded anywhere.

> Not affiliated with or endorsed by Telegram. "Telegram" is a trademark of its respective owner.

![Private chat with voice message, location and photo](docs/screenshots/light.png)

| Group chat with poll | Night mode |
|---|---|
| ![Group chat](docs/screenshots/group.png) | ![Night mode](docs/screenshots/dark.png) |

| Search across all chats |
|---|
| ![Search](docs/screenshots/search.png) |

<sub>All screenshots use fictional demo data (see [Try it with demo data](#try-it-with-demo-data)).</sub>

## Features

- Chat list with folders (All / Personal / Groups / Channels / Left), sorted by last activity
- Message bubbles with grouping, tails, date separators, replies (click to jump), forwards, edits and reactions
- Photos, videos, GIFs, stickers, round video messages, files, audio
- Voice messages with an inline player and waveform
- Locations (opened in OpenStreetMap), polls, calls, contacts, service messages
- Global search across all chats (Ctrl+K) and in-chat search with highlighting (Ctrl+F)
- Jump to date
- Shared media panel (media / files / audio / links)
- Full-screen media viewer (← → to navigate, Esc to close), with "Show in chat" and "Show in folder"
- Your profile, profile photos, contacts and stories
- Day and night themes
- Handles large chats smoothly (messages are rendered in windows as you scroll)
- Multiple exports: pick the export date at startup, or switch at any time from the menu

## Requirements

- Windows 10/11 (or Windows Server)
- PowerShell 7 (`pwsh`) **or** the built-in Windows PowerShell 5.1
- Microsoft Edge or Google Chrome (any browser works as a fallback)

No installation and no external dependencies: the server is a small C# class compiled on the fly by PowerShell.

## Usage

1. Export your data from Telegram Desktop choosing **Machine-readable JSON** as the format.
2. Put the export folder(s) inside a `DataExport` folder next to this project, e.g.

   ```
   SomeFolder\
   ├── DataExport\
   │   ├── DataExport_2026-11-26-json\   (contains result.json)
   │   └── DataExport_2027-03-01-json\
   └── TelegramExportViewer\             (this repository)
   ```

   Exports are discovered automatically up to 4 folder levels deep (any folder containing `result.json`).
3. Double-click **`TelegramExportViewer.cmd`**.

If there is only one export it opens directly. Otherwise a picker lists the exports by date. You can also type a different exports folder in the picker. It is remembered in `%LOCALAPPDATA%\TelegramExportViewer\root.txt`.

Closing the window also stops the local server.

### Try it with demo data

No export at hand? Generate a small fictional one (made-up people, generated pictures) and open it:

```
pwsh tools\make-demo.ps1
TelegramExportViewer.cmd -Root demo\DataExport
```

### Command-line options

```
TelegramExportViewer.cmd [-Root <exports folder>] [-Port <port>] [-NoBrowser]
```

| Option       | Default                       | Description                               |
|--------------|-------------------------------|-------------------------------------------|
| `-Root`      | `..\DataExport` or last used  | Folder that contains the exports          |
| `-Port`      | `47615`                       | Local port (the next free one is used if busy) |
| `-NoBrowser` | –                             | Start only the server, then open `http://localhost:47615/` yourself |

## Project layout

```
TelegramExportViewer.cmd   launcher
server.ps1                 starts the server and the app window
server.cs                  local HTTP server (static files, export discovery, media with range requests)
app/index.html             UI markup
app/app.css                styles (day/night themes)
app/app.js                 UI logic
tools/make-demo.ps1        generates a fictional demo export
docs/screenshots/          README screenshots
```

## Privacy

The server listens on `localhost` only and serves files only from inside the selected exports folder. Your export is personal data, so **never commit it to the repository**. The included `.gitignore` excludes `DataExport/` and `result.json`.

## Limitations

- Telegram exports don't include other users' profile pictures, so avatars show coloured initials.
- Animated `.tgs` stickers are shown as their static preview.
- Media that the export skipped (size limits in the export settings) is shown as "not included".

## License

[MIT](LICENSE)
