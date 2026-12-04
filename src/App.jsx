import { useCallback, useEffect, useMemo, useState } from 'react';
import './App.css';

const FILES = 'abcdefgh';
const INITIAL = [
  ['bR','bN','bB','bQ','bK','bB','bN','bR'],
  Array(8).fill('bP'), Array(8).fill(null), Array(8).fill(null),
  Array(8).fill(null), Array(8).fill(null), Array(8).fill('wP'),
  ['wR','wN','wB','wQ','wK','wB','wN','wR'],
];
const GLYPH = { wK:'♔', wQ:'♕', wR:'♖', wB:'♗', wN:'♘', wP:'♙', bK:'♚', bQ:'♛', bR:'♜', bB:'♝', bN:'♞', bP:'♟' };
const LABEL = { K:'King', Q:'Queen', R:'Rook', B:'Bishop', N:'Knight', P:'Pawn' };
const other = c => c === 'w' ? 'b' : 'w';
const inside = (r,c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const squareName = ([r,c]) => `${FILES[c]}${8-r}`;
const fresh = () => ({ board: INITIAL.map(row => [...row]), turn:'w', castle:{wK:true,wQ:true,bK:true,bQ:true}, ep:null, halfmove:0, fullmove:1, last:null });

function attacked(board, r, c, by) {
  const pawnRow = r + (by === 'w' ? 1 : -1);
  for (const dc of [-1,1]) if (inside(pawnRow,c+dc) && board[pawnRow][c+dc] === `${by}P`) return true;
  for (const [dr,dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) if (inside(r+dr,c+dc) && board[r+dr][c+dc] === `${by}N`) return true;
  for (const [dr,dc] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) {
    let nr=r+dr,nc=c+dc,dist=1;
    while(inside(nr,nc)) { const p=board[nr][nc]; if(p){ if(p[0]===by && (p[1]==='Q' || (dist===1 && p[1]==='K') || (dr===0||dc===0 ? p[1]==='R' : p[1]==='B'))) return true; break; } nr+=dr;nc+=dc;dist++; }
  }
  return false;
}
function inCheck(board,color) { for(let r=0;r<8;r++) for(let c=0;c<8;c++) if(board[r][c]===`${color}K`) return attacked(board,r,c,other(color)); return true; }
function pseudo(state,r,c) {
  const b=state.board, p=b[r][c]; if(!p) return [];
  const color=p[0], kind=p[1], moves=[];
  const add=(nr,nc,extra={})=>{ if(inside(nr,nc) && (!b[nr][nc] || (b[nr][nc][0]!==color && b[nr][nc][1]!=='K'))) moves.push({from:[r,c],to:[nr,nc],...extra}); };
  if(kind==='P') {
    const d=color==='w'?-1:1, start=color==='w'?6:1, last=color==='w'?0:7;
    if(inside(r+d,c)&&!b[r+d][c]) { add(r+d,c,{promotion:r+d===last}); if(r===start&&!b[r+2*d][c]) add(r+2*d,c,{double:true}); }
    for(const dc of [-1,1]) { const nr=r+d,nc=c+dc; if(inside(nr,nc)&&b[nr][nc]&&b[nr][nc][0]!==color&&b[nr][nc][1]!=='K') add(nr,nc,{promotion:nr===last}); else if(state.ep&&state.ep[0]===nr&&state.ep[1]===nc) moves.push({from:[r,c],to:[nr,nc],enPassant:true}); }
  } else if(kind==='N') { for(const [dr,dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) add(r+dr,c+dc); }
  else if(kind==='K') {
    for(let dr=-1;dr<=1;dr++) for(let dc=-1;dc<=1;dc++) if(dr||dc) add(r+dr,c+dc);
    const home=color==='w'?7:0, enemy=other(color);
    if(r===home&&c===4&&!attacked(b,home,4,enemy)) {
      const k=`${color}K`, q=`${color}Q`;
      if(state.castle[k]&&b[home][5]===null&&b[home][6]===null&&b[home][7]===`${color}R`&&!attacked(b,home,5,enemy)&&!attacked(b,home,6,enemy)) moves.push({from:[r,c],to:[home,6],castle:'K'});
      if(state.castle[q]&&b[home][1]===null&&b[home][2]===null&&b[home][3]===null&&b[home][0]===`${color}R`&&!attacked(b,home,3,enemy)&&!attacked(b,home,2,enemy)) moves.push({from:[r,c],to:[home,2],castle:'Q'});
    }
  } else {
    const dirs=[]; if(kind==='R'||kind==='Q') dirs.push([-1,0],[1,0],[0,-1],[0,1]); if(kind==='B'||kind==='Q') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
    for(const [dr,dc] of dirs) { let nr=r+dr,nc=c+dc; while(inside(nr,nc)) { if(!b[nr][nc]) moves.push({from:[r,c],to:[nr,nc]}); else { if(b[nr][nc][0]!==color&&b[nr][nc][1]!=='K') moves.push({from:[r,c],to:[nr,nc]}); break; } nr+=dr;nc+=dc; } }
  }
  return moves;
}
function applyMove(s,m,promotion='Q') {
  const n={...s,board:s.board.map(row=>[...row]),castle:{...s.castle},ep:null,last:m};
  const [[r,c],[tr,tc]]= [m.from,m.to], piece=n.board[r][c], color=piece[0], captured=m.enPassant?n.board[tr+(color==='w'?1:-1)][tc]:n.board[tr][tc];
  n.board[r][c]=null; if(m.enPassant)n.board[tr+(color==='w'?1:-1)][tc]=null;
  n.board[tr][tc]=m.promotion?`${color}${promotion}`:piece;
  if(m.castle){const rookFrom=m.castle==='K'?7:0,rookTo=m.castle==='K'?5:3;n.board[tr][rookTo]=n.board[tr][rookFrom];n.board[tr][rookFrom]=null;}
  if(piece[1]==='K'){n.castle[`${color}K`]=false;n.castle[`${color}Q`]=false;}
  if(piece[1]==='R'){if(r===7&&c===0)n.castle.wQ=false;if(r===7&&c===7)n.castle.wK=false;if(r===0&&c===0)n.castle.bQ=false;if(r===0&&c===7)n.castle.bK=false;}
  if(captured==='wR'){if(tr===7&&tc===0)n.castle.wQ=false;if(tr===7&&tc===7)n.castle.wK=false;} if(captured==='bR'){if(tr===0&&tc===0)n.castle.bQ=false;if(tr===0&&tc===7)n.castle.bK=false;}
  if(m.double)n.ep=[(r+tr)/2,c]; n.halfmove=piece[1]==='P'||captured?0:s.halfmove+1; n.turn=other(color); if(color==='b')n.fullmove=s.fullmove+1;
  return n;
}
function legalMoves(s,r,c) { const p=s.board[r][c]; if(!p)return []; return pseudo(s,r,c).filter(m=>!inCheck(applyMove(s,m).board,p[0])); }
function allLegal(s,color=s.turn) { const out=[]; for(let r=0;r<8;r++)for(let c=0;c<8;c++)if(s.board[r][c]?.[0]===color)out.push(...legalMoves(s,r,c));return out; }
function san(s,m,next,promotion='Q') {
  const p=s.board[m.from[0]][m.from[1]], capture=Boolean(s.board[m.to[0]][m.to[1]])||m.enPassant;
  let text=m.castle?(m.castle==='K'?'O-O':'O-O-O'):'';
  if(!m.castle){ if(p[1]==='P'){if(capture)text+=FILES[m.from[1]];}else text+=p[1]; if(capture)text+='x'; text+=squareName(m.to); if(m.promotion)text+=`=${promotion}`; }
  if(inCheck(next.board,next.turn))text+=allLegal(next).length?'+' :'#';
  return text;
}
const clock = seconds => `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;

export default function App(){
  const [game,setGame]=useState(fresh), [selected,setSelected]=useState(null), [moves,setMoves]=useState([]), [history,setHistory]=useState([]), [clocks,setClocks]=useState({w:600,b:600}), [running,setRunning]=useState(true), [promotion,setPromotion]=useState(null), [notice,setNotice]=useState('');
  const choices=useMemo(()=>selected?legalMoves(game,...selected):[],[game,selected]);
  const check=inCheck(game.board,game.turn), available=useMemo(()=>allLegal(game),[game]);
  const mate=check&&available.length===0, stalemate=!check&&available.length===0, timeout=clocks.w===0||clocks.b===0;
  useEffect(()=>{if(!running||mate||stalemate||timeout)return; const id=setInterval(()=>setClocks(v=>({...v,[game.turn]:Math.max(0,v[game.turn]-1)})),1000);return()=>clearInterval(id);},[game.turn,running,mate,stalemate,timeout]);
  const play=useCallback((m,promo='Q')=>{const before={game,moves,clocks};const notation=san(game,m,applyMove(game,m,promo),promo);setHistory(h=>[...h,before]);setGame(applyMove(game,m,promo));setMoves(v=>[...v,notation]);setSelected(null);setPromotion(null);setNotice('');},[game,moves,clocks]);
  const clickSquare=(r,c)=>{if(mate||stalemate||timeout||promotion)return;const p=game.board[r][c];if(selected){const m=choices.find(x=>x.to[0]===r&&x.to[1]===c);if(m){if(m.promotion)setPromotion(m);else play(m);return;}}
    if(p&&p[0]===game.turn){setSelected([r,c]);setNotice('');}else{setSelected(null);setNotice(p?`That is ${p[0]==='w'?'White':'Black'}’s ${LABEL[p[1]].toLowerCase()}. Choose one of your own pieces.`:'That move is not legal. Select a highlighted square.');}};
  const undo=()=>{if(!history.length)return;const prev=history.at(-1);setGame(prev.game);setMoves(prev.moves);setClocks(prev.clocks);setHistory(h=>h.slice(0,-1));setSelected(null);setPromotion(null);setNotice('');};
  const restart=()=>{setGame(fresh());setSelected(null);setMoves([]);setHistory([]);setClocks({w:600,b:600});setRunning(true);setPromotion(null);setNotice('');};
  const capturedWhite=history.reduce((list,h,i)=>{const now=history[i+1]?.game??game;const a=h.game.board.flat().filter(Boolean),b=now.board.flat().filter(Boolean);const gone=a.find(x=>x[0]==='b'&&a.filter(y=>y===x).length>b.filter(y=>y===x).length);if(gone)list.push(gone);return list;},[]);
  const capturedBlack=history.reduce((list,h,i)=>{const now=history[i+1]?.game??game;const a=h.game.board.flat().filter(Boolean),b=now.board.flat().filter(Boolean);const gone=a.find(x=>x[0]==='w'&&a.filter(y=>y===x).length>b.filter(y=>y===x).length);if(gone)list.push(gone);return list;},[]);
  const status=mate?`${game.turn==='w'?'Black':'White'} wins by checkmate`:stalemate?'Draw by stalemate':timeout?`${clocks.w===0?'White':'Black'} ran out of time`:check?`${game.turn==='w'?'White':'Black'} is in check`:`${game.turn==='w'?'White':'Black'} to move`;
  return <main className="app-shell"><header className="topbar"><a className="brand" href="#home" aria-label="Knightfall home"><span className="brand-mark">♞</span><span>KNIGHTFALL<span className="brand-dot">.</span></span></a><div className="topbar-note"><span className="offline-dot"/> LOCAL GAME <span className="top-divider">/</span> NO ACCOUNT NEEDED</div><button className="new-game top-new" onClick={restart}><span>＋</span> New game</button></header>
    <section className="workspace"><div className="game-column"><div className="game-heading"><div><div className="eyebrow">THE CLASSIC, REIMAGINED</div><h1>Take your time.<br/><em>Make your move.</em></h1></div><div className={`turn-badge ${check?'is-check':''}`}><span className="turn-dot"/>{status}</div></div>
      <div className="board-frame"><div className="opponent-strip"><div className="player-avatar black-avatar">♚</div><div className="player-meta"><strong>Black</strong><span>Player 2</span></div><div className={`captured-tray ${game.turn==='b'?'active-turn':''}`}>{capturedBlack.map((p,i)=><span key={i}>{GLYPH[p]}</span>)}</div><div className={`clock ${game.turn==='b'&&!timeout?'clock-live':''}`}>{clock(clocks.b)}</div></div>
        <div className="board-layout"><div className="rank-labels">{[8,7,6,5,4,3,2,1].map(n=><span key={n}>{n}</span>)}</div><div className="board" role="grid" aria-label="Chess board">{game.board.map((row,r)=>row.map((piece,c)=>{const isLight=(r+c)%2===0, picked=selected?.[0]===r&&selected?.[1]===c, target=choices.find(m=>m.to[0]===r&&m.to[1]===c), last=game.last&&(game.last.from[0]===r&&game.last.from[1]===c||game.last.to[0]===r&&game.last.to[1]===c), king=piece===`${game.turn}K`&&check;return <button key={`${r}-${c}`} role="gridcell" aria-label={`${squareName([r,c])}${piece?`, ${piece[0]==='w'?'White':'Black'} ${LABEL[piece[1]]}`:''}${target?', legal move':''}`} className={`square ${isLight?'light':'dark'} ${picked?'selected':''} ${last?'last-move':''} ${king?'king-check':''}`} onClick={()=>clickSquare(r,c)}>{piece&&<span className={`piece ${piece[0]==='w'?'white-piece':'black-piece'}`}>{GLYPH[piece]}</span>}{target&&<span className={target.capture||game.board[r][c]?'capture-ring':'move-dot'}/>}</button>;}))}</div><div className="file-labels">{FILES.split('').map(f=><span key={f}>{f}</span>)}</div></div>
        <div className="player-strip"><div className="player-avatar white-avatar">♔</div><div className="player-meta"><strong>White</strong><span>Player 1</span></div><div className={`captured-tray ${game.turn==='w'?'active-turn':''}`}>{capturedWhite.map((p,i)=><span key={i}>{GLYPH[p]}</span>)}</div><div className={`clock ${game.turn==='w'&&!timeout?'clock-live':''}`}>{clock(clocks.w)}</div></div></div>
      <div className="board-footer"><span><span className="footer-dot"/>{timeout?'TIME EXPIRED':mate?'GAME OVER':stalemate?'DRAW':running?'LIVE GAME':'PAUSED'}</span><span>10 MIN <span className="top-divider">·</span> RAPID</span></div></div>
    <aside className="side-column"><div className="panel move-panel"><div className="panel-header"><div><div className="eyebrow">YOUR MATCH</div><h2>Move list</h2></div><span className="move-count">{moves.length} PLY</span></div><div className="move-list" aria-live="polite">{moves.length===0?<div className="empty-moves"><span className="empty-knight">♘</span><strong>The board is yours.</strong><span>White makes the first move.</span></div>:<>{Array.from({length:Math.ceil(moves.length/2)},(_,i)=><div className="move-row" key={i}><span className="move-number">{i+1}.</span><span className={i*2===moves.length-1?'latest-move':''}>{moves[i*2]}</span><span className={i*2+1===moves.length-1?'latest-move':''}>{moves[i*2+1]||''}</span></div>)}</>}</div><div className="move-actions"><button className="secondary-button" onClick={undo} disabled={!history.length}>↶ <span>Undo move</span></button><button className="secondary-button" onClick={()=>setRunning(v=>!v)} disabled={mate||stalemate||timeout}>Ⅱ <span>{running?'Pause':'Resume'} clock</span></button></div></div>
      <div className="panel status-panel"><div className="panel-header compact"><div><div className="eyebrow">ON THE BOARD</div><h2>Game status</h2></div><span className={`status-icon ${check?'check-status':''}`}>{mate?'♜':check?'!':stalemate?'½':'♟'}</span></div><p className="status-message">{mate?'Checkmate. The king has nowhere left to go.':stalemate?'No legal moves remain. The game is a draw.':timeout?'The clock has run out.':check?'Check! Your king is under attack.':`${game.turn==='w'?'White':'Black'} to move. ${available.length} legal moves available.`}</p><div className="status-rule"/><div className="status-stats"><span>MOVE</span><strong>{game.fullmove}</strong><span>TURN</span><strong>{game.turn==='w'?'WHITE':'BLACK'}</strong></div></div>
      <div className="tip-card"><span className="tip-icon">✳</span><p><strong>A little tip</strong><br/>Click a piece to see every legal square it can reach. The rest is up to you.</p></div>
      {notice&&<div className="notice" role="alert">{notice}</div>}
    </aside></section><footer className="page-footer"><span>KNIGHTFALL <span className="brand-dot">·</span> A GAME FOR TWO</span><span>EVERY MOVE COUNTS</span></footer>
    {promotion&&<div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Choose a promotion piece"><div className="promotion-card"><div className="eyebrow">PAWN PROMOTION</div><h2>Choose your piece</h2><p>Your pawn reached the other side.</p><div className="promotion-options">{['Q','R','B','N'].map(k=><button key={k} onClick={()=>play(promotion,k)} aria-label={`Promote to ${LABEL[k]}`}><span className={`piece ${game.turn==='w'?'white-piece':'black-piece'}`}>{GLYPH[`${game.turn}${k}`]}</span><small>{LABEL[k]}</small></button>)}</div></div></div>}
  </main>;
}
