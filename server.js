const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const QRCode = require("qrcode");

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
    code: room.code,
    started: room.started,
    endsAt: room.endsAt,
    players: room.players.map(p => ({
      id: p.id, name: p.name, score: Math.floor(p.score),
      carPosition: Math.min(88, p.score / 7)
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
    const player = { id: socket.id, name, score: 0, lastUpdate: 0 };
    room.players.push(player);
    socket.join(code);
    socket.emit("joined", { id: socket.id, name });
    broadcast(room);
  });

  socket.on("player:noise", ({ code, level }) => {
    const room = rooms.get(String(code || "").toUpperCase());
    if (!room || !room.started) return;
    const player = room.players.find(p => p.id === socket.id);
    if (!player) return;

    const now = Date.now();
    if (now - player.lastUpdate < 90) return;
    const elapsed = Math.min(0.15, (now - (player.lastUpdate || now - 100)) / 1000);
    player.lastUpdate = now;

    // Ignore quiet background noise. Louder sound earns more points.
    const safeLevel = Math.max(0, Math.min(1, Number(level) || 0));
    const strength = Math.max(0, safeLevel - 0.06);
    player.score += strength * 85 * elapsed;

    // Send live scores to the host and players throughout the full 30 seconds.
    broadcast(room);
  });

  socket.on("host:start", code => {
    const room = rooms.get(String(code || "").toUpperCase());
    if (!room || room.host !== socket.id || room.started || room.players.length === 0) return;
    room.players.forEach(p => { p.score = 0; p.lastUpdate = 0; });
    room.started = true;
    room.endsAt = Date.now() + 30000;
    broadcast(room);
    room.timer = setTimeout(() => {
      room.started = false;
      room.endsAt = null;
      const ranking = [...room.players].sort((a,b) => b.score - a.score);
      io.to(room.code).emit("result", ranking.map(p => ({
        name: p.name, score: Math.floor(p.score)
      })));
      broadcast(room);
    }, 30000);
  });

  socket.on("host:reset", code => {
    const room = rooms.get(String(code || "").toUpperCase());
    if (!room || room.host !== socket.id) return;
    clearTimeout(room.timer);
    room.started = false;
    room.endsAt = null;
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