/* PAC RACE — realtime multiplayer server
 * Serves the static client and relays room messages over WebSockets.
 * Rooms are ephemeral (in-memory). A host creates a room; players join it.
 */
"use strict";

const path = require("path");
const http = require("http");
const express = require("express");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 3000;

const app = express();
app.use(express.static(path.join(__dirname, "public")));

// Health check (Railway pings this)
app.get("/healthz", (_req, res) => res.status(200).send("ok"));

// Fallback: always serve the app shell
app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

/**
 * rooms: Map<roomCode, {
 *   host: WebSocket | null,
 *   players: Map<playerId, WebSocket>
 * }>
 */
const rooms = new Map();

function getRoom(code) {
  if (!rooms.has(code)) {
    rooms.set(code, { host: null, players: new Map() });
  }
  return rooms.get(code);
}

function cleanupRoom(code) {
  const room = rooms.get(code);
  if (!room) return;
  if (!room.host && room.players.size === 0) rooms.delete(code);
}

function safeSend(ws, obj) {
  if (ws && ws.readyState === ws.OPEN) {
    try { ws.send(JSON.stringify(obj)); } catch (_) {}
  }
}

function broadcastToPlayers(room, obj, exceptId) {
  for (const [pid, ws] of room.players) {
    if (pid === exceptId) continue;
    safeSend(ws, obj);
  }
}

wss.on("connection", (ws) => {
  ws.meta = { room: null, role: null, playerId: null };

  ws.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (!msg || typeof msg !== "object") return;

    const code = String(msg.room || "").toUpperCase();
    if (!code) return;

    // ---- Registration handshake ----
    if (msg.type === "host-register") {
      const room = getRoom(code);
      room.host = ws;
      ws.meta = { room: code, role: "host", playerId: null };
      safeSend(ws, { type: "host-registered", room: code });
      return;
    }

    if (msg.type === "player-register") {
      const room = getRoom(code);
      const pid = String(msg.playerId || "");
      if (!pid) return;
      room.players.set(pid, ws);
      ws.meta = { room: code, role: "player", playerId: pid };
      return; // actual "join-request" is relayed below on its own
    }

    // For all other messages, we relay based on role.
    const room = rooms.get(code);
    if (!room) return;

    if (ws.meta.role === "player") {
      // Player -> Host only (join-request, leave, progress, etc.)
      safeSend(room.host, msg);
    } else if (ws.meta.role === "host") {
      // Host -> targeted player, or broadcast to all players
      if (msg.targetPlayerId) {
        safeSend(room.players.get(msg.targetPlayerId), msg);
      } else {
        broadcastToPlayers(room, msg);
      }
    }
  });

  ws.on("close", () => {
    const { room: code, role, playerId } = ws.meta || {};
    if (!code) return;
    const room = rooms.get(code);
    if (!room) return;

    if (role === "host") {
      room.host = null;
      // Tell players the host is gone
      broadcastToPlayers(room, { type: "host-gone", room: code });
    } else if (role === "player" && playerId) {
      room.players.delete(playerId);
      // Tell host this player left
      safeSend(room.host, { type: "leave", room: code, id: playerId });
    }
    cleanupRoom(code);
  });

  ws.on("error", () => { /* swallow; close handler does cleanup */ });
});

// Heartbeat to drop dead sockets
setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) return ws.terminate();
    ws.isAlive = false;
    try { ws.ping(); } catch (_) {}
  });
}, 30000);
wss.on("connection", (ws) => {
  ws.isAlive = true;
  ws.on("pong", () => { ws.isAlive = true; });
});

server.listen(PORT, () => {
  console.log(`PAC RACE server listening on :${PORT}`);
});
