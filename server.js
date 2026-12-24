const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const QRCode = require("qrcode");
const os = require("os");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static(__dirname));

const PORT = process.env.PORT || 3000;
const rooms = new Map();

function makeCode() {
  return Math.random().toString(36).slice(2, 7).toUpperCase();
}
function roomFor(code) {
  if (!rooms.has(code)) rooms.set(code, {
    code, host: null, players: [], started: false, endsAt: null, timer: null
  });
  return rooms.get(code);
}
function publicState(room) {
  return {
    code: room.code, started: room.started, endsAt: room.endsAt,
    players: room.players.map(p => ({
      id: p.id, name: p.name, progress: p.progress, finished: p.finished
    }))
  };
}
function broadcast(room) {
  io.to(room.code).emit("state", publicState(room));
}

app.get("/api/new-room", async (req, res) => {
  let code = makeCode();
  while (rooms.has(code)) code = makeCode();
  const room = roomFor(code);
  const base = `${req.protocol}://${req.get("host")}`;
  const joinUrl = `${base}/join.html?room=${code}`;
  const qr = await QRCode.toDataURL(joinUrl, { width: 280, margin: 1 });
  res.json({ code, joinUrl, qr });
});

io.on("connection", socket => {
  socket.on("host:join", code => {
    const room = roomFor(String(code || "").toUpperCase());
    room.host = socket.id;
    socket.join(room.code);
    socket.emit("state", publicState(room));
  });

  socket.on("player:join", ({ code, name }) => {
    code = String(code || "").toUpperCase();
    name = String(name || "").trim().slice(0, 18);
    const room = rooms.get(code);
    if (!room || !name || room.started || room.players.length >= 30) {
      socket.emit("join:error", "Ойын табылмады, басталып кеткен немесе орын жоқ.");
      return;
    }
    const player = { id: socket.id, name, progress: 0, finished: false, lastUpdate: 0 };
    room.players.push(player);
    socket.join(code);
    socket.emit("joined", { id: socket.id, name });
    broadcast(room);
  });

  socket.on("player:noise", ({ code, level }) => {
    const room = rooms.get(String(code || "").toUpperCase());
    if (!room || !room.started) return;
    const player = room.players.find(p => p.id === socket.id);
    if (!player || player.finished) return;
    const now = Date.now();
    if (now - player.lastUpdate < 100) return;
    player.lastUpdate = now;
    const safeLevel = Math.max(0, Math.min(1, Number(level) || 0));
    // Ignore background noise; scale louder shouts into faster movement.
    const strength = Math.max(0, (safeLevel - 0.08) / 0.92);
    player.progress = Math.min(100, player.progress + strength * 2.2);
    if (player.progress >= 100) player.finished = true;
    broadcast(room);
  });

  socket.on("host:start", code => {
    const room = rooms.get(String(code || "").toUpperCase());
    if (!room || room.host !== socket.id || room.started || room.players.length === 0) return;
    room.started = true;
    room.endsAt = Date.now() + 30000;
    broadcast(room);
    room.timer = setTimeout(() => {
      room.started = false;
      room.endsAt = null;
      const ranking = [...room.players].sort((a,b) => b.progress - a.progress);
      io.to(room.code).emit("result", ranking.map(p => ({ name: p.name, progress: Math.round(p.progress) })));
      broadcast(room);
    }, 30000);
  });

  socket.on("host:reset", code => {
    const room = rooms.get(String(code || "").toUpperCase());
    if (!room || room.host !== socket.id) return;
    clearTimeout(room.timer);
    room.started = false; room.endsAt = null;
    room.players = [];
    broadcast(room);
  });

  socket.on("disconnect", () => {
    for (const room of rooms.values()) {
      const old = room.players.length;
      room.players = room.players.filter(p => p.id !== socket.id);
      if (room.host === socket.id) room.host = null;
      if (old !== room.players.length) broadcast(room);
    }
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Aikay Race running on port ${PORT}`);
});
