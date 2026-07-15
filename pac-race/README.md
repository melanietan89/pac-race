# PAC RACE — Realtime Multiplayer

A party maze-tracing race. One screen hosts the lobby and shows the racetrack;
players join from their own phones by scanning a QR code, upload a face photo,
and trace the maze with their finger to move their racer. Bottom two are
eliminated each round until a champion remains.

This version uses a **WebSocket server** so real, separate phones can play
together over the internet — unlike a standalone HTML file, which can only sync
tabs inside one browser.

## Architecture

- `server.js` — Express static server + WebSocket relay. Rooms are in-memory
  and ephemeral. The host registers a room; players register into it. The
  server relays messages between the host screen and player phones.
- `public/index.html` — the full game client (host view + player view in one
  file). It connects back to the same origin over `ws://` / `wss://`.

## Run locally

```bash
npm install
npm start
# open http://localhost:3000
```

Open the host view in one browser, click **Create host lobby**, then open the
join link (or scan the QR) on a phone or second device on the same network.

## Deploy to Railway

1. Push this repo to GitHub (see below).
2. In Railway: **New Project → Deploy from GitHub repo** → pick this repo.
3. Railway auto-detects Node, runs `npm install`, and starts with `npm start`.
   `PORT` is injected automatically — the server reads `process.env.PORT`.
4. Under **Settings → Networking**, click **Generate Domain**. That public
   HTTPS URL is your host link. WebSockets run over `wss://` automatically
   because the site is served over HTTPS.

Health check path is `/healthz`.

## Deploy to GitHub

```bash
git init
git add .
git commit -m "PAC RACE multiplayer"
git branch -M main
git remote add origin https://github.com/<you>/pac-race.git
git push -u origin main
```

`node_modules/` is gitignored — Railway installs dependencies during build.
