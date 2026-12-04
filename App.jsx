import { useEffect, useState } from 'react';
import { U, initG, opp, fmt, legal, inCheck, makeMove } from './chess.js';

const playerName = (color) => color === 'w' ? 'White' : 'Black';
const pieceName = { K: 'King', Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight', P: 'Pawn' };
const files = 'abcdefgh';

export default function App() {
  const [minutes, setMinutes] = useState(10);
  const [game, setGame] = useState(initG);
  const [history, setHistory] = useState([]);
  const [clocks, setClocks] = useState({ w: 600, b: 600 });
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState('');
  const [promotion, setPromotion] = useState(null);
  const [flipped, setFlipped] = useState(false);
  const [sound, setSound] = useState(false);
  const targets = selected == null ? [] : legal(game, selected);

  useEffect(() => {
    if (game.over) return undefined;
    const timer = window.setInterval(() => {
      setClocks(current => {
        if (current[game.turn] <= 0) return current;
        const left = Math.max(0, current[game.turn] - 1);
        if (left === 0) {
          setGame(currentGame => ({ ...currentGame, over: 'time' }));
          setNotice(`Time expired. ${playerName(opp(game.turn))} wins.`);
        }
        return { ...current, [game.turn]: left };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [game.turn, game.over]);

  function resetGame(nextMinutes = minutes) {
    setGame(initG()); setHistory([]); setClocks({ w: nextMinutes * 60, b: nextMinutes * 60 });
    setSelected(null); setPromotion(null); setNotice('');
  }
  function playMove(from, to, promote = 'Q') {
    const result = makeMove(game, from, to, promote);
    setHistory(previous => [...previous, { game, clocks }]);
    setGame(result.ng); setNotice(''); setSelected(null); setPromotion(null);
    if (sound) {
      try {
        const context = new window.AudioContext(); const oscillator = context.createOscillator(); const gain = context.createGain();
        oscillator.frequency.value = game.board[to] ? 340 : 540;
        gain.gain.setValueAtTime(0.035, context.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.09);
        oscillator.connect(gain); gain.connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + 0.09); oscillator.onended = () => context.close();
      } catch { /* Audio is optional; the game remains fully playable without it. */ }
    }
  }
  function chooseSquare(index) {
    if (game.over || promotion) return;
    const piece = game.board[index];
    if (selected != null && targets.includes(index)) {
      const movingPiece = game.board[selected];
      if (movingPiece[1] === 'P' && (index >> 3 === 0 || index >> 3 === 7)) setPromotion({ from: selected, to: index });
      else playMove(selected, index);
      return;
    }
    if (piece && piece[0] === game.turn) {
      setSelected(index); setNotice(''); return;
    }
    if (selected != null) setNotice('That move is not legal. Choose a highlighted square.');
    else if (piece) setNotice(`It is ${playerName(game.turn)}’s turn.`);
    else setNotice('Select one of your pieces first.');
    setSelected(null);
  }
  function undoMove() {
    if (!history.length) return;
    const previous = history[history.length - 1];
    setHistory(history.slice(0, -1)); setGame(previous.game); setClocks(previous.clocks);
    setSelected(null); setPromotion(null); setNotice(`${playerName(previous.game.turn)} to move — last move undone.`);
  }

  const checkedSquare = inCheck(game.board, game.turn) ? game.board.indexOf(`${game.turn}K`) : -1;
  const moveRows = [];
  for (let index = 0; index < game.moves.length; index += 2) moveRows.push({ number: index / 2 + 1, white: game.moves[index], black: game.moves[index + 1] || '' });
  const indices = [...Array(8).keys()];
  const rows = flipped ? [...indices].reverse() : indices;
  const cols = flipped ? [...indices].reverse() : indices;
  const upperCaptures = game.cap.b;
  const lowerCaptures = game.cap.w;

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Quiet Square home"><span className="brand-mark">♞</span><span>QUIET<span className="brand-soft">SQUARE</span></span></a>
        <div className="offline-label"><i /> LOCAL GAME <b>·</b> OFFLINE READY</div>
        <button className="sound-button" onClick={() => setSound(value => !value)} aria-label={sound ? 'Mute move sounds' : 'Enable move sounds'} title={sound ? 'Mute move sounds' : 'Enable move sounds'}>{sound ? '♫' : '♬'}</button>
      </header>

      <section className="intro" id="top">
        <div><div className="eyebrow">THE CLASSIC, ON YOUR OWN TERMS</div><h1>Make your <em>move.</em></h1><p>A quiet little corner for a game of chess. Two players, one board, no connection required.</p></div>
        <div className="mode-card"><span>GAME MODE</span><strong>LOCAL · 2 PLAYERS</strong><i>♟ &nbsp; PASS &amp; PLAY</i></div>
      </section>

      <div className="play-layout">
        <section className="board-column" aria-label="Chess board">
          <PlayerStrip color="b" active={game.turn === 'b' && !game.over} seconds={clocks.b} captured={upperCaptures} />
          <div className="board-frame"><div className="chessboard" role="grid" aria-label="Chess board">
            {rows.map((row, rowIndex) => cols.map((col, colIndex) => {
              const index = row * 8 + col; const piece = game.board[index]; const target = targets.includes(index);
              const lastMove = game.last?.includes(index); const checked = checkedSquare === index; const isSelected = selected === index;
              const capture = target && (piece || index === game.ep && selected != null && game.board[selected]?.[1] === 'P');
              const classes = ['square', (row + col) % 2 === 0 ? 'light-square' : 'dark-square', isSelected && 'selected', lastMove && 'last-move', checked && 'in-check'].filter(Boolean).join(' ');
              return <button key={index} className={classes} role="gridcell" onClick={() => chooseSquare(index)} aria-label={`${files[col]}${8-row}${piece ? ` ${piece[0] === 'w' ? 'white' : 'black'} ${pieceName[piece[1]]}` : ''}${target ? ', legal destination' : ''}`}>
                {colIndex === 0 && <span className="coordinate rank-coordinate">{8-row}</span>}{rowIndex === 7 && <span className="coordinate file-coordinate">{files[col]}</span>}
                {piece && <span className={`piece ${piece[0] === 'w' ? 'white-piece' : 'black-piece'}`}>{U[piece[1]]}</span>}
                {target && <span className={capture ? 'capture-ring' : 'move-dot'} />}
              </button>;
            }))}
          </div></div>
          <PlayerStrip color="w" active={game.turn === 'w' && !game.over} seconds={clocks.w} captured={lowerCaptures} bottom />
        </section>

        <aside className="side-panel">
          <section className="status-card"><div className="status-meta"><span className={`turn-disc ${game.turn === 'w' ? 'disc-white' : 'disc-black'}`} /><span>{game.over ? 'GAME OVER' : 'GAME IN PROGRESS'}</span><b>{game.over ? 'FINAL' : 'LIVE'}</b></div><div className="status-message">{notice || (game.over ? (game.over === 'mate' ? 'Checkmate — game over' : game.over === 'stale' ? 'Draw by stalemate' : 'Time expired') : `${playerName(game.turn)} to move`)}</div>{checkedSquare >= 0 && !game.over && <div className="check-alert">CHECK <span>Your king is under attack</span></div>}</section>

          <section className="panel-section control-section"><SectionTitle>GAME CONTROLS</SectionTitle><div className="time-control"><label htmlFor="time-control">Time per player</label><select id="time-control" value={minutes} onChange={event => { const value = Number(event.target.value); setMinutes(value); resetGame(value); }}>{[3, 5, 10, 15, 30].map(value => <option key={value} value={value}>{value} minutes</option>)}</select></div><button className="new-game" onClick={() => resetGame()}><span>↻</span> New game</button><div className="secondary-buttons"><button onClick={undoMove} disabled={!history.length}>↶ &nbsp; Undo move</button><button onClick={() => { setFlipped(value => !value); setSelected(null); }}>⇅ &nbsp; Flip board</button></div></section>

          <section className="panel-section history-section"><div className="history-heading"><SectionTitle>MOVE HISTORY</SectionTitle><span>{game.moves.length} PLY</span></div><div className="move-list" aria-live="polite">{moveRows.length === 0 ? <div className="empty-history"><span>♙</span><p>The board is yours.<br />Make the first move.</p></div> : <div className="move-grid">{moveRows.map(row => <div className="move-row" key={row.number}><span className="move-number">{row.number}.</span><span className={game.moves.at(-1) === row.white ? 'latest-move' : ''}>{row.white}</span><span className={game.moves.at(-1) === row.black && row.black ? 'latest-move' : ''}>{row.black}</span></div>)}</div>}</div>{game.moves.length > 0 && <div className="last-moves"><span>LAST MOVES</span><strong>{game.moves.slice(-2).join('  ')}</strong></div>}</section>
          <div className="panel-note"><span>♜</span> Every move stays on this device.</div>
        </aside>
      </div>

      {notice && <div className="notice-toast" role="status"><span>!</span>{notice}<button onClick={() => setNotice('')} aria-label="Dismiss message">×</button></div>}
      {promotion && <div className="modal-backdrop"><section className="promotion-dialog" role="dialog" aria-modal="true" aria-labelledby="promotion-title"><div className="eyebrow">A PAWN HAS REACHED THE END</div><h2 id="promotion-title">Choose your promotion</h2><p>Select a piece for your pawn.</p><div className="promotion-choices">{['Q', 'R', 'B', 'N'].map(letter => <button key={letter} onClick={() => playMove(promotion.from, promotion.to, letter)} aria-label={`Promote to ${pieceName[letter]}`}><span className="piece white-piece">{U[letter]}</span><small>{pieceName[letter]}</small></button>)}</div><button className="cancel-promotion" onClick={() => setPromotion(null)}>Cancel</button></section></div>}
      <footer className="page-footer"><span>♙ &nbsp; GOOD GAMES, GOOD COMPANY.</span><span>BUILT FOR THE BOARD BETWEEN YOU.</span></footer>
    </main>
  );
}

function PlayerStrip({ color, active, seconds, captured, bottom = false }) {
  return <div className={`player-strip ${bottom ? 'bottom-strip' : ''} ${active ? 'active-player' : ''}`}><div className="player-details"><div className={`player-avatar ${color === 'w' ? 'avatar-light' : 'avatar-dark'}`}>{color === 'w' ? '♔' : '♚'}</div><div><div className="player-name">{playerName(color)} <span>PLAYER {color === 'w' ? '1' : '2'}</span></div><div className="captured-pieces" aria-label={`Pieces captured by ${playerName(color)}`}>{captured.map((piece, index) => <span key={index} className={piece[0] === 'w' ? 'captured-white' : 'captured-black'}>{U[piece[1]]}</span>)}</div></div></div><div className={`clock ${active ? 'clock-active' : ''} ${seconds < 30 ? 'clock-low' : ''}`}><span>◷</span>{fmt(seconds)}</div></div>;
}
function SectionTitle({ children }) { return <div className="section-title">{children}</div>; }
