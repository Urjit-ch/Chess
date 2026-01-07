import { useEffect, useState, useRef } from 'react';
import { Chess } from 'chess.js';
import { io } from 'socket.io-client';
import { Chessboard } from 'react-chessboard';

const SERVER_URL = 'http://localhost:4000';

export default function App() {
  const [socket, setSocket] = useState(null);
  const [gameId, setGameId] = useState('');
  const [connected, setConnected] = useState(false);
  const [players, setPlayers] = useState(0);
  const [color, setColor] = useState('');
  const [fen, setFen] = useState(new Chess().fen());
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [highlightSquares, setHighlightSquares] = useState({});
  
  const chessRef = useRef(new Chess());

  // Connect to server
  useEffect(() => {
    const s = io(SERVER_URL, { transports: ['websocket'] });
    setSocket(s);

    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));

    s.on('state', ({ fen: newFen, color: assignedColor }) => {
      chessRef.current.load(newFen);
      setFen(newFen);
      if (assignedColor) setColor(assignedColor);
    });

    s.on('players', ({ count }) => setPlayers(count));
    s.on('illegal', () => setFen(chessRef.current.fen()));

    return () => s.disconnect();
  }, []);

  // Create game
  const createGame = async () => {
    const res = await fetch(`${SERVER_URL}/create-game`, { method: 'POST' });
    const data = await res.json();
    setGameId(data.gameId);
    if (socket) socket.emit('join', { gameId: data.gameId });
  };

  // Join game
  const joinGame = () => {
    if (!socket || !gameId) return;
    socket.emit('join', { gameId });
  };

  // Highlight legal moves
  const showLegalMoves = (square) => {
    const moves = chessRef.current.moves({ square, verbose: true });
    if (moves.length === 0) {
      setHighlightSquares({});
      return;
    }
    const newHighlights = {};
    moves.forEach(m => {
      newHighlights[m.to] = {
        background: 'radial-gradient(circle, #fffc00 36%, transparent 40%)',
        borderRadius: '50%'
      };
    });
    setHighlightSquares(newHighlights);
  };

  // Handle square click
  const onSquareClick = (square) => {
    // If no piece selected yet
    if (!selectedSquare) {
      // Only allow selecting your own pieces
      const piece = chessRef.current.get(square);
      if (!piece || piece.color !== color) return;
      setSelectedSquare(square);
      showLegalMoves(square);
    } else {
      // Attempt move
      const move = chessRef.current.move({
        from: selectedSquare,
        to: square,
        promotion: 'q'
      });

      if (move) {
        setFen(chessRef.current.fen());
        socket.emit('move', { gameId, from: selectedSquare, to: square, promotion: 'q' });
      }
      setSelectedSquare(null);
      setHighlightSquares({});
    }
  };

  const resetGame = () => {
    if (!socket || !gameId) return;
    socket.emit('reset', { gameId });
  };

  return (
    <div style={{ padding: 20 }}>
      <h1>Realtime Chess</h1>
      <p>{connected ? '🟢 Connected' : '🔴 Disconnected'} • Players: {players}</p>
      <p>You are: {color === 'w' ? 'White' : color === 'b' ? 'Black' : 'Spectator'}</p>

      <div style={{ marginBottom: 10 }}>
        <button onClick={createGame}>Create Game</button>
        <input
          value={gameId}
          onChange={(e) => setGameId(e.target.value.toUpperCase())}
          placeholder="Enter Game ID"
          style={{ marginLeft: 10 }}
        />
        <button onClick={joinGame}>Join</button>
        <button onClick={resetGame} style={{ marginLeft: 10 }}>Reset</button>
      </div>

      <Chessboard
        position={fen}
        boardOrientation={color === 'b' ? 'black' : 'white'}
        onSquareClick={onSquareClick}
        customSquareStyles={highlightSquares}
        arePiecesDraggable={false}
      />

      {gameId && <p>Game ID: {gameId} — share with a friend to join.</p>}
    </div>
  );
}
