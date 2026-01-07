const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');
const { Chess } = require('chess.js');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: 'http://localhost:5173',
    methods: ['GET', 'POST']
  }
});

// Store games in memory
const games = {};

// Health check
app.get('/', (req, res) => res.json({ status: 'ok' }));

// Create a game
app.post('/create-game', (req, res) => {
  const gameId = Math.random().toString(36).substring(2, 8).toUpperCase();
  games[gameId] = {
    chess: new Chess(),
    players: {}
  };
  res.json({ gameId });
});

// Socket.io events
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  // Join a game
  socket.on('join', ({ gameId }) => {
    if (!games[gameId]) return;
    socket.join(gameId);

    // Assign color
    const playerCount = Object.keys(games[gameId].players).length;
    const assignedColor = playerCount === 0 ? 'w' : playerCount === 1 ? 'b' : null;
    if (assignedColor) {
      games[gameId].players[socket.id] = assignedColor;
    }

    io.to(gameId).emit('players', {
      count: Object.keys(games[gameId].players).length
    });
    socket.emit('state', {
      fen: games[gameId].chess.fen(),
      color: games[gameId].players[socket.id] || null
    });
  });

  // Handle move
  socket.on('move', ({ gameId, from, to, promotion }) => {
    const game = games[gameId];
    if (!game) return;

    const move = game.chess.move({ from, to, promotion });
    if (!move) {
      socket.emit('illegal');
      return;
    }
    io.to(gameId).emit('state', { fen: game.chess.fen() });
  });

  // Reset game
  socket.on('reset', ({ gameId }) => {
    const game = games[gameId];
    if (!game) return;
    game.chess.reset();
    io.to(gameId).emit('state', { fen: game.chess.fen() });
  });

  // Disconnect
  socket.on('disconnect', () => {
    for (const gameId in games) {
      delete games[gameId].players[socket.id];
      io.to(gameId).emit('players', {
        count: Object.keys(games[gameId].players).length
      });
    }
    console.log('Client disconnected:', socket.id);
  });
});

server.listen(4000, () => console.log(`Server running on port 4000`));
