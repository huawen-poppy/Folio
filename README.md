# Folio

A personal reading library for researchers. Choose topics, discover recent papers, open the originals and keep searchable notes alongside each paper. One installation serves one reader on multiple devices.

## Run locally

1. Install [Node.js](https://nodejs.org/) 22 or later. Download and unpack the repository.
2. Open a terminal in the folder containing `server.mjs` and run `node server.mjs`. No package installation or AI subscription is required.
3. Open [Folio](http://127.0.0.1:8787/) in a browser. Enter the username **folio** and the generated password from **data/password**. Keep this file private.
4. Choose **Topics**, enter one research interest per line, and save. Select **Find papers**. Pick a paper, open its DOI and type in **Reading notes**. Wait for **Synced** before switching devices.
5. Find previous entries under **Library** or **My notes**. Use **Add paper** for a URL you already have.

Stop the server with Ctrl+C. Start it again in the same folder to reopen your library.

## Daily discovery

To enable unattended searches, run this instead of the usual start command on macOS or Linux.

```sh
FOLIO_DAILY=1 node server.mjs
```

On Windows PowerShell, set `$env:FOLIO_DAILY="1"` and then run `node server.mjs`.

Leave the process running. After your topics have synced, Folio checks every five minutes and refreshes once per day at or after 09:30 in the server's local time zone. Restarting later that day catches up. The results appear in the app. No email, push service or ChatGPT automation is included.

Folio sends topic strings to [Crossref](https://www.crossref.org/) for bibliographic matching over the last 30 days. It selects up to five distinct DOIs, alternating among topics. Scheduled searches rotate the starting topic and skip saved DOIs. A repeated manual search can return existing papers. Matches depend on publisher metadata and may include other publication types. Abstract excerpts come from Crossref. They are not AI reviews or measurements of social popularity. Check the original before citing. Third-party material retains its own rights.

## Laptop and phone

Use one running server and the same HTTPS address on both devices. The app binds to loopback by default. For example, on a machine configured with [Tailscale Serve](https://tailscale.com/kb/1312/serve), run `tailscale serve 8787` in a second terminal and open the private HTTPS address on both devices connected to your private network. Keep the server running and awake. Never expose the HTTP listener directly to the internet. GitHub Pages alone cannot run this backend.

Each browser caches edits locally and checks for updates on focus and every 12 seconds while visible. Revision checks reject stale saves. When two nonempty notes conflict, review the combined versions. This is a personal app. Anyone with the server password has access to the whole library. Use a separate installation and browser profile for each reader.

## Data and backups

- The server writes the library and topics to **data/library.json**. Set **FOLIO_DATA** to move this directory, **PORT** to change the port or **FOLIO_PASSWORD** to supply a strong password of at least 12 characters.
- Keep one server process per data folder. Stop it before copying that folder. Files and browser caches are unencrypted. Protect your devices and keep backups outside the repository.
- **Export backup** downloads papers and notes. **Import backup** merges a trusted Folio JSON export by URL. To migrate from another edition, export there first, import here, then set your topics. Topic preferences are included only in the full server backup.
- The sync request limit is approximately two million characters. This edition stores links and plain text, not PDF files. Browser storage limits also apply.
- Crossref receives search terms and normal connection metadata. Reading notes stay on your server and devices. Opening a paper visits the publisher.

## Development

Run `node --test test.mjs` for offline tests. The browser UI and merge logic live in **index.html**, the authenticated API and scheduler in **server.mjs**, and Crossref discovery in **search.mjs**.

MIT licensed. See [LICENSE](LICENSE).
