"use strict";

const $ = selector => document.querySelector(selector);
const ranks = 'abcdefghi';
const kanji = '一二三四五六七八九';
const names = ' 歩香桂銀角飛金玉と杏圭全馬龍';
const drops = 'PLNSGBR';
const handNames = '歩香桂銀金角飛';
const index = square => (+square[0] - 1) * 9 + ranks.indexOf(square[1]);
const number = value => (value > 0 ? '+' : '') + value;
const grid = $('#grid');
const historyBox = $('#history');

// Each entry is a complete position. Browsing it never changes the live game.
let timeline = [];
let cursor = 0;
let selected = '';
let tip = '';
let busy = true;
let resigned = false;
let graphOpen = false;
let worker;
const latest = () => timeline.length - 1;
const reviewing = () => cursor !== latest();
const moves = () => timeline.slice(1).map(p => p.move);
const current = () => timeline[cursor];
const ended = () => current().end !== null || resigned;

const prefs = { level: 1, playSound: true, showTargets: true, showLast: true };
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem('kinoniwa.settings')));
} catch { /* Private browsing may disable storage. */ }

function applyPreferences() {
  $('#difficulty').textContent = ['初級', '中級', '上級'][prefs.level];
  $('#sound').setAttribute('aria-pressed', prefs.playSound);
  $('#sound').title = prefs.playSound ? '駒音を消す' : '駒音を鳴らす';
  $('#sound use').setAttribute('href', prefs.playSound ? '#volume' : '#muted');
  document.querySelectorAll('[name=level]').forEach(el => el.checked = +el.value === prefs.level);
  for (const key of ['playSound', 'showTargets', 'showLast']) $('#'+key).checked = prefs[key];
  try { localStorage.setItem('kinoniwa.settings', JSON.stringify(prefs)); } catch {}
}

let audio;
function enableAudio() {
  if (!prefs.playSound || !window.AudioContext) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  } catch { /* Audio is optional. */ }
}

// A short noise impulse and rapidly decaying wood resonances.
function clack() {
  if (!prefs.playSound || !audio || audio.state !== 'running') return;
  const rate = audio.sampleRate;
  const buffer = audio.createBuffer(1, Math.ceil(.095 * rate), rate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    samples[i] = (Math.random() - .5) * Math.exp(-380*t)
      + (.24*Math.sin(9200*t) + .13*Math.sin(18320*t)) * Math.exp(-105*t)
      + .1*Math.sin(3700*t) * Math.exp(-65*t);
  }
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.connect(audio.destination);
  source.start();
}

function moveLabel(u, position) {
  const piece = u[1] === '*' ? handNames[drops.indexOf(u[0])] : names[position.board[index(u)] % 16];
  const suffix = u[4] ? '成' : u[1] === '*' ? '打' : '';
  return '０１２３４５６７８９'[u[2]] + kanji[ranks.indexOf(u[3])] + piece + suffix;
}

function setupBoard() {
  for (let y = 0; y < 9; y++) {
    for (let x = 9; x > 0; x--) {
      const cell = document.createElement('button');
      cell.dataset.pos = x + ranks[y];
      cell.className = 'cell';
      if ([7,4].includes(x) && [2,5].includes(y)) cell.classList.add('dot');
      if (!y) cell.innerHTML += '<small class="file">' + x + '</small>';
      if (x === 1) cell.innerHTML += '<small class="rank">' + kanji[y] + '</small>';
      cell.disabled = true;
      grid.appendChild(cell);
    }
  }
}

function drawBoard(position, locked) {
  const targets = new Set();
  if (selected && (prefs.showTargets || tip)) {
    for (const move of position.legal) {
      if (move.startsWith(selected) && (!tip || move === tip)) targets.add(move.slice(2,4));
    }
  }
  const last = prefs.showLast && position.move;
  for (const cell of grid.children) {
    const s = cell.dataset.pos;
    const p = position.board[index(s)];
    const t = p % 16;
    const piece = p === 24 ? '王' : names[t];
    cell.disabled = locked;
    cell.classList.toggle('selected', selected === s);
    cell.classList.toggle('target', targets.has(s));
    cell.classList.toggle('from', !!last && last.slice(0,2) === s);
    cell.classList.toggle('last', !!last && last.slice(2,4) === s);
    cell.classList.toggle('checked', position.check && t === 8 && (p > 16) === !!(cursor % 2));
    if (+cell.dataset.piece === p) continue;
    cell.dataset.piece = p;
    const name = s[0] + kanji[ranks.indexOf(s[1])] + (p ? (p > 16 ? ' 後手 ' : ' 先手 ') + piece : ' 空き');
    cell.setAttribute('aria-label', name);
    cell.querySelector('.wrap')?.remove();
    if (p) {
      const size = t === 8 ? 'king' : t === 1 ? 'pawn' : '';
      const owner = p > 16 ? ' enemy' : '';
      cell.insertAdjacentHTML('beforeend',
        '<span class="wrap '+ size + owner +'"><span class="piece '+ (t > 8 ? 'red' : '') +'">'+piece+'</span></span>');
    }
  }
}

function drawPlayers(position, locked) {
  for (const i of [0, 1]) {
    const player = i ? $('#opponent') : $('#human');
    const tray = player.querySelector('.tray');
    const status = player.querySelector('.status');
    let message = '';
    if (!reviewing() && !ended() && cursor % 2 === i) {
      message = i ? '思考中…' : tip ? 'ヒント　' + moveLabel(tip, position) : busy ? '考え中…' : 'あなたの手番';
      if (position.check && !tip) message = i ? '王手・思考中' : '王手です';
    }
    status.textContent = message;
    const buttons = [];
    position.hands[i].forEach((n,k) => {
      if (!n) return;
      const code = drops[k] + '*';
      const button = document.createElement('button');
      button.disabled = !!i || locked;
      if (!i) button.dataset.pos = code;
      button.classList.toggle('selected', !i && selected === code);
      button.setAttribute('aria-label', handNames[k] + ' ' + n + '枚');
      button.innerHTML = handNames[k] + (n > 1 ? '<sup>' + n + '</sup>' : '');
      buttons.push(button);
    });
    tray.classList.toggle('vacant', !buttons.length);
    tray.replaceChildren(...(buttons.length ? buttons : ['なし']));
  }
}

function drawNotice(position) {
  const notice = $('#notice');
  notice.hidden = !reviewing() && !ended();
  $('#mobileReview').hidden = !reviewing();
  $('#backOne').disabled = cursor === 0;
  $('#reviewCount').textContent = cursor + ' / ' + latest() + ' 手';
  if (reviewing()) {
    notice.textContent = cursor + '手目';
    const button = document.createElement('button');
    button.textContent = '対局に戻る';
    button.onclick = () => review(latest());
    notice.append(button);
  } else if (ended()) {
    const win = (position.end === 1) === (cursor % 2 === 0);
    notice.textContent = resigned ? '投了　AIの勝ち' : position.end === 0 ? '千日手・引き分け' : win ? 'あなたの勝ち' : 'AIの勝ち';
  }
}

function drawGraph() {
  const scale = Math.max(100, ...timeline.map(p => Math.abs(p.score)));
  const points = timeline.map((p,i) => [10 + 280*i/latest(), 80 - 70*p.score/scale]);
  const [x,y] = points[cursor];
  $('#graph').innerHTML = `
    <svg viewBox="0 0 300 160" preserveAspectRatio="none" role="img" aria-label="先手有利が上、後手有利が下。現在 ${cursor}手目、評価値 ${number(current().score)}">
      <rect x="10" y="10" width="280" height="70" fill="#71ceaa12" stroke="none"/>
      <rect x="10" y="80" width="280" height="70" fill="#c7886612" stroke="none"/>
      <path d="M10 80H290" stroke="#81acac" stroke-dasharray="3 4"/>
      <path d="M${x} 10V150" stroke="#f6cd7499"/>
      <polyline points="${points.join(' ')}" stroke="#f4cd85" stroke-width="2"/>
      <circle cx="${x}" cy="${y}" r="4" stroke="none" fill="#ffedbd"/>
    </svg>
    <p>先手 ＋${scale}　／　後手 −${scale}</p>`;
}

function drawRecord() {
  const n = latest();
  $('#movesTab').setAttribute('aria-pressed', !graphOpen);
  $('#graphTab').setAttribute('aria-pressed', graphOpen);
  $('#empty').hidden = n > 0;
  $('#empty p').textContent = graphOpen ? '指すと形勢の推移を表示します' : 'まだ指し手がありません';
  $('#replay').hidden = !n;
  $('#graph').hidden = !n || !graphOpen;
  historyBox.hidden = !n || graphOpen;
  $('#count').textContent = cursor + ' / ' + n + ' 手';
  $('#prev').disabled = $('#first').disabled = busy || !cursor;
  $('#next').disabled = $('#last').disabled = busy || !reviewing();
  if (!n) return;
  if (graphOpen) return drawGraph();
  historyBox.innerHTML = timeline.slice(1).map((p, i) => `
    <button class="entry ${i % 2 ? 'ai' : ''}" data-index="${i+1}" aria-current="${cursor === i+1}" ${busy ? 'disabled' : ''}>
      <small>${i+1}</small><span class="side">${p.label}</span><small>${number(p.score)}</small>
    </button>`).join('');
  const active = historyBox.querySelector('[aria-current=true]');
  if (!active) historyBox.scrollTop = 0;
  else {
    const offset = active.getBoundingClientRect().top - historyBox.getBoundingClientRect().top;
    if (offset < 0 || offset + active.offsetHeight > historyBox.clientHeight) {
      historyBox.scrollTop += offset - (historyBox.clientHeight - active.offsetHeight)/2;
    }
  }
}

function render() {
  const position = current();
  const locked = busy || reviewing() || ended();
  drawBoard(position, locked);
  drawPlayers(position, locked);
  drawNotice(position);
  const v = position.score;
  $('#score').textContent = number(v);
  $('#fill').style.width = (50 + 48 * Math.tanh(v / 900)) + '%';
  $('#evalText').textContent = Math.abs(v) < 100 ? '互角' : (v > 0 ? '先手' : '後手') + '有利';
  $('#undo').disabled = busy || reviewing() || !latest();
  $('#save').disabled = !latest();
  $('#resign').disabled = $('#hint').disabled = locked;
  $('#newGame').disabled = busy;
  drawRecord();
}

function review(ply, focusBoard = false) {
  if (busy || ply < 0 || ply > latest()) return;
  cursor = ply;
  selected = tip = '';
  render();
  if (focusBoard && matchMedia('(max-width: 830px)').matches) {
    $('.table').scrollIntoView({block:'start'});
  }
}

// Requests are serial: a player move, then the AI reply, or a hint.
function request(line, ai = false) {
  return new Promise((resolve,reject) => {
    worker ??= new Worker('worker.js');
    worker.onmessage = e => resolve(e.data);
    worker.onerror = reject;
    worker.postMessage({moves:line, ai, level:prefs.level});
  });
}

function failed(retry) {
  worker?.terminate();
  worker = null;
  $('#retry').onclick = () => {
    $('#error').close();
    retry();
  };
  $('#error').showModal();
}

async function start() {
  busy = true;
  $('#newGame').disabled = true;
  try {
    timeline = [await request([])];
  } catch {
    failed(start);
    return;
  }
  busy = resigned = false;
  review(0);
}

async function play(originalMove) {
  let move = originalMove;
  busy = true;
  selected = tip = '';
  $('#hint').disabled = $('#undo').disabled = $('#resign').disabled = $('#newGame').disabled = true;
  const before = latest();
  try {
    do {
      const position = await request([...moves(), move]);
      position.move = move;
      position.label = moveLabel(move, current());
      timeline.push(position);
      cursor++;
      clack();
      if (ended() || !(cursor % 2)) break;
      render();
      const [reply] = await Promise.all([request(moves(), true), new Promise(r => setTimeout(r, 550))]);
      move = reply.move;
    } while (true);
  } catch {
    timeline.length = before + 1;
    cursor = before;
    failed(() => play(originalMove));
  }
  busy = false;
  render();
}

function choose(square) {
  if (busy || reviewing() || ended()) return;
  enableAudio();
  const legal = current().legal;
  const options = selected ? legal.filter(u => u.startsWith(selected + square)) : [];
  if (options.length === 2) {
    const promote = $('#promote');
    for (const [id, suffix] of [['#yesPromote','+'], ['#noPromote','']]) {
      $(id).onclick = () => {
        promote.close();
        play(selected + square + suffix);
      };
    }
    promote.showModal();
  } else if (options.length) {
    play(options[0]);
  } else {
    tip = '';
    selected = selected !== square && legal.some(u => u.startsWith(square)) ? square : '';
    drawBoard(current(), false);
    drawPlayers(current(), false);
  }
}

function confirmAction(title, description, ok, action) {
  $('#prompt').textContent = title;
  $('#description').textContent = description;
  $('#accept').textContent = ok;
  $('#accept').onclick = () => {
    $('#confirm').close();
    action();
  };
  $('#confirm').showModal();
}

$('#undo').onclick = () => {
  timeline.length -= latest() % 2 ? 1 : 2;
  resigned = false;
  review(latest());
};
$('#newGame').onclick = () => {
  if (!latest()) return start();
  confirmAction('新しい対局を始めますか？', '現在の棋譜は消えます。残す場合は先に棋譜を保存してください。', '始める', start);
};
$('#resign').onclick = () => confirmAction('投了しますか？', '投了すると、AIの勝ちになります。', '投了する', () => {
  resigned = true;
  selected = tip = '';
  render();
});
$('#hint').onclick = async () => {
  busy = true;
  tip = selected = '';
  render();
  try {
    tip = (await request(moves(), true)).move;
    selected = tip.slice(0,2);
  } catch {
    failed(() => $('#hint').click());
  }
  busy = false;
  render();
};
$('#save').onclick = () => {
  const link = document.createElement('a');
  link.href = 'data:text/plain;charset=utf-8,' + encodeURIComponent('position startpos moves ' + moves().join(' '));
  link.download = 'kinoniwa.usi.txt';
  link.click();
};
$('#first').onclick = () => review(0);
$('#backOne').onclick = $('#prev').onclick = () => review(cursor - 1);
$('#forwardOne').onclick = $('#next').onclick = () => review(cursor + 1);
$('#last').onclick = () => review(latest());
historyBox.onclick = e => {
  const entry = e.target.closest('[data-index]');
  if (entry) review(+entry.dataset.index, true);
};
$('#graph').onclick = e => {
  const svg = e.target.closest('svg');
  if (!svg) return;
  const rect = svg.getBoundingClientRect();
  const x = 300 * (e.clientX - rect.left) / rect.width;
  review(Math.round(Math.min(1, Math.max(0,(x - 10) / 280)) * latest()), true);
};
for (const id of ['#movesTab','#graphTab']) {
  $(id).onclick = () => {
    graphOpen = id === '#graphTab';
    if (timeline.length) drawRecord();
  };
}
$('#sound').onclick = () => {
  prefs.playSound = !prefs.playSound;
  applyPreferences();
  enableAudio();
  clack();
};
$('#settings').onchange = ({target}) => {
  if (target.name === 'level') prefs.level = +target.value;
  else prefs[target.id] = target.checked;
  applyPreferences();
  if (timeline.length) render();
};
document.addEventListener('click', e => {
  const button = e.target.closest('button');
  if (!button) return;
  if (button.dataset.pos) choose(button.dataset.pos);
  if (button.dataset.open) $('#'+button.dataset.open).showModal();
  if (button.classList.contains('dismiss')) button.closest('dialog').close();
});

setupBoard();
applyPreferences();
start();
