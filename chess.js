// Pure chess logic (no libraries). Board index i = row*8 + col, row 0 = rank 8.
export const U = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
export const opp = (c) => (c === 'w' ? 'b' : 'w');
export const sqName = (i) => 'abcdefgh'[i & 7] + (8 - (i >> 3));
export const fmt = (s) => {
  s = Math.max(0, Math.ceil(s));
  return String((s / 60) | 0).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
};

export const initG = () => {
  const b = Array(64).fill(null), r = 'RNBQKBNR';
  for (let c = 0; c < 8; c++) {
    b[c] = 'b' + r[c]; b[8 + c] = 'bP'; b[48 + c] = 'wP'; b[56 + c] = 'w' + r[c];
  }
  return { board: b, turn: 'w', castle: { wK: 1, wQ: 1, bK: 1, bQ: 1 }, ep: -1,
           moves: [], cap: { w: [], b: [] }, last: null, over: '' };
};

const N_ = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
const K_ = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const D_ = [[-1,-1],[-1,1],[1,-1],[1,1]];
const O_ = [[-1,0],[1,0],[0,-1],[0,1]];

export function attacked(b, sq, by) {
  const r = sq >> 3, c = sq & 7;
  const at = (rr, cc, t) => rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === by + t;
  const dr = by === 'w' ? 1 : -1;
  if (at(r + dr, c - 1, 'P') || at(r + dr, c + 1, 'P')) return true;
  for (const [a, d] of N_) if (at(r + a, c + d, 'N')) return true;
  for (const [a, d] of K_) if (at(r + a, c + d, 'K')) return true;
  for (const [dirs, ts] of [[D_, 'BQ'], [O_, 'RQ']])
    for (const [a, d] of dirs) {
      let rr = r + a, cc = c + d;
      while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
        const p = b[rr * 8 + cc];
        if (p) { if (p[0] === by && ts.includes(p[1])) return true; break; }
        rr += a; cc += d;
      }
    }
  return false;
}

export const inCheck = (b, col) => {
  const king = b.indexOf(col + 'K');
  return king >= 0 && attacked(b, king, opp(col));
};

// pseudo-legal moves (may leave own king in check)
function gen(g, i) {
  const b = g.board, p = b[i], col = p[0], t = p[1], r = i >> 3, c = i & 7, out = [];
  const add = (rr, cc) => {
    if (rr < 0 || rr > 7 || cc < 0 || cc > 7) return false;
    const q = b[rr * 8 + cc];
    if (!q) { out.push(rr * 8 + cc); return true; }
    // The opposing king is checked, never captured; a game ends at checkmate.
    if (q[0] !== col && q[1] !== 'K') out.push(rr * 8 + cc);
    return false;
  };
  if (t === 'P') {
    const d = col === 'w' ? -1 : 1, st = col === 'w' ? 6 : 1;
    if (!b[(r + d) * 8 + c]) {
      out.push((r + d) * 8 + c);
      if (r === st && !b[(r + 2 * d) * 8 + c]) out.push((r + 2 * d) * 8 + c);
    }
    for (const dc of [-1, 1]) {
      const cc = c + dc; if (cc < 0 || cc > 7) continue;
      const to = (r + d) * 8 + cc;
      if ((b[to] && b[to][0] !== col && b[to][1] !== 'K') ||
          (to === g.ep && !b[to])) out.push(to);
    }
  } else if (t === 'N') N_.forEach(([a, d]) => add(r + a, c + d));
  else if (t === 'K') {
    K_.forEach(([a, d]) => add(r + a, c + d));
    const hr = col === 'w' ? 7 : 0, k = hr * 8 + 4, en = opp(col);
    if (i === k && !attacked(b, k, en)) {
      if (g.castle[col + 'K'] && b[k + 3] === col + 'R' && !b[k + 1] && !b[k + 2] &&
          !attacked(b, k + 1, en) && !attacked(b, k + 2, en)) out.push(k + 2);
      if (g.castle[col + 'Q'] && b[k - 4] === col + 'R' && !b[k - 1] && !b[k - 2] && !b[k - 3] &&
          !attacked(b, k - 1, en) && !attacked(b, k - 2, en)) out.push(k - 2);
    }
  } else {
    const dirs = t === 'B' ? D_ : t === 'R' ? O_ : [...D_, ...O_];
    for (const [a, d] of dirs) {
      let rr = r + a, cc = c + d;
      while (add(rr, cc) && !b[rr * 8 + cc]) { rr += a; cc += d; }
    }
  }
  return out;
}

// returns { board, castle, ep, cap }
export function apply(g, f, t, pr = 'Q') {
  const b = [...g.board], p = b[f], col = p[0], castle = { ...g.castle };
  let cap = b[t], ep = -1;
  if (p[1] === 'P' && t === g.ep && !cap) { // en passant
    const cs = t + (col === 'w' ? 8 : -8); cap = b[cs]; b[cs] = null;
  }
  b[t] = p; b[f] = null;
  if (p[1] === 'K' && Math.abs(t - f) === 2) { // castling: move rook
    if (t > f) { b[t - 1] = b[f + 3]; b[f + 3] = null; }
    else { b[t + 1] = b[f - 4]; b[f - 4] = null; }
  }
  if (p[1] === 'P' && ((t >> 3) === 0 || (t >> 3) === 7)) b[t] = col + pr;
  if (p[1] === 'P' && Math.abs(t - f) === 16) ep = (f + t) / 2;
  if (p[1] === 'K') { castle[col + 'K'] = 0; castle[col + 'Q'] = 0; }
  for (const s of [f, t]) {
    if (s === 56) castle.wQ = 0; if (s === 63) castle.wK = 0;
    if (s === 0) castle.bQ = 0; if (s === 7) castle.bK = 0;
  }
  return { board: b, castle, ep, cap };
}

// fully legal destination squares for the piece on square i
export function legal(g, i) {
  if (i < 0 || i >= 64 || !g.board[i]) return [];
  const col = g.board[i][0];
  return gen(g, i).filter((t) => !inCheck(apply(g, i, t).board, col));
}

export function hasMoves(g) {
  for (let i = 0; i < 64; i++)
    if (g.board[i] && g.board[i][0] === g.turn && legal(g, i).length) return true;
  return false;
}

// Plays a move; returns the new game state and a status message.
export function makeMove(g, f, t, pr = 'Q') {
  const p = g.board[f], col = p[0], res = apply(g, f, t, pr);
  let san;
  if (p[1] === 'K' && Math.abs(t - f) === 2) san = t > f ? 'O-O' : 'O-O-O';
  else {
    const isCap = !!res.cap;
    if (p[1] === 'P')
      san = (isCap ? 'abcdefgh'[f & 7] + 'x' : '') + sqName(t) +
            ((t >> 3 === 0 || t >> 3 === 7) ? '=' + pr : '');
    else {
      let dis = '';
      const others = [];
      for (let j = 0; j < 64; j++)
        if (j !== f && g.board[j] === p && legal(g, j).includes(t)) others.push(j);
      if (others.length) {
        if (others.every((j) => (j & 7) !== (f & 7))) dis = 'abcdefgh'[f & 7];
        else if (others.every((j) => (j >> 3) !== (f >> 3))) dis = String(8 - (f >> 3));
        else dis = sqName(f);
      }
      san = p[1] + dis + (isCap ? 'x' : '') + sqName(t);
    }
  }
  const ng = { ...g, board: res.board, castle: res.castle, ep: res.ep, turn: opp(col), last: [f, t] };
  const chk = inCheck(ng.board, ng.turn), any = hasMoves(ng);
  const name = (c) => (c === 'w' ? 'White' : 'Black');
  let msg, over = '';
  if (chk && !any) { san += '#'; over = 'mate'; msg = `♚ Checkmate! ${name(col)} wins.`; }
  else if (!any) { over = 'stale'; msg = 'Stalemate – draw.'; }
  else if (chk) { san += '+'; msg = `Check! ${name(ng.turn)} to move`; }
  else msg = `${name(ng.turn)} to move`;
  ng.over = over;
  ng.moves = [...g.moves, san];
  ng.cap = { ...g.cap };
  if (res.cap) ng.cap[col] = [...g.cap[col], res.cap];
  return { ng, msg };
}
