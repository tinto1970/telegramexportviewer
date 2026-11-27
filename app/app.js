/* Telegram Export Viewer – browse Telegram Desktop JSON exports with a Telegram-like UI */
'use strict';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');

const S = {
  root: '', exports: [], exp: null, data: null, meId: '', meName: '',
  chats: [], byKey: new Map(), folder: 'all',
  chat: null, lo: 0, hi: 0, busy: false,
  find: { q: '', hits: [], pos: -1 },
  mark: '',
};

const WINDOW = 160, CHUNK = 100, MAXWIN = 480;

/* ======================================================== icons */
const IC = {
  checks: '<svg viewBox="0 0 24 24"><path d="M2 12.5l4 4 8-9M10.5 15.5l1 1 8-9"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M7 4.5h3.5v15H7zM13.5 4.5H17v15h-3.5z"/></svg>',
  group: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8.5" r="3.2"/><path d="M3 19c.8-3.2 3.2-5 6-5s5.2 1.8 6 5M16 5.5a3 3 0 010 6M18 14c1.7.6 2.8 2.2 3.2 4.8"/></svg>',
  channel: '<svg viewBox="0 0 24 24"><path d="M4 10v4h3l6 4V6L7 10zM16.5 9a4 4 0 010 6"/></svg>',
  bot: '<svg viewBox="0 0 24 24"><rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24"><path d="M6.5 3.5h11v17l-5.5-4-5.5 4z"/></svg>',
  ghost: '<svg viewBox="0 0 24 24"><circle cx="12" cy="9" r="4"/><path d="M4.5 20c1.3-3.5 4-5.5 7.5-5.5s6.2 2 7.5 5.5"/></svg>',
  phone: '<svg viewBox="0 0 24 24"><path d="M5 4h3l1.5 4.5-2 1.5a12 12 0 006.5 6.5l1.5-2L20 16v3a1.5 1.5 0 01-1.5 1.5A16 16 0 013.5 5.5 1.5 1.5 0 015 4z"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M12 22s7-6.5 7-12a7 7 0 10-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5" fill="#fff" stroke="none"/></svg>',
  noFile: '<svg viewBox="0 0 24 24"><path d="M14 3.5H7A1.5 1.5 0 005.5 5v14A1.5 1.5 0 007 20.5h10a1.5 1.5 0 001.5-1.5V8z"/><path d="M14 3.5V8h4.5M9.5 12.5l5 5M14.5 12.5l-5 5"/></svg>',
};

/* ======================================================== helpers */
const AV_GRAD = [['#ff885e', '#ff516a'], ['#ffcd6a', '#ffa85c'], ['#82b1ff', '#665fff'], ['#a0de7e', '#54cb68'], ['#53edd6', '#28c9b7'], ['#72d5fd', '#2a9ef1'], ['#e0a2f3', '#d669ed']];
const NAME_COL = ['#d45246', '#d87b29', '#9257d4', '#3ca031', '#2b9fb3', '#3a83d1', '#c74f8b'];
const NAME_COL_DARK = ['#ff8c7f', '#ffb168', '#c9a2ff', '#8fe07c', '#6cdcec', '#7bbaff', '#ff8ac0'];

function numId(s) { const m = String(s || '').match(/\d+/); return m ? Number(m[0].slice(-9)) : hashStr(String(s || '')); }
function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
function colorIdx(id) { return numId(id) % 7; }
function nameColor(id) { return (document.body.classList.contains('dark') ? NAME_COL_DARK : NAME_COL)[colorIdx(id)]; }
function initials(name) {
  const w = String(name || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  if (!w.length) return (String(name || '?').trim()[0] || '?').toUpperCase();
  return (w[0][0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase();
}
function avatarHtml(id, name, cls = '', icon = '') {
  const g = AV_GRAD[colorIdx(id)];
  return `<div class="avatar ${cls}" style="background:linear-gradient(${g[0]},${g[1]})">${icon || esc(initials(name))}</div>`;
}
function photoAvatar(src, cls = '') { return `<div class="avatar ${cls}" style="background-image:url('${src}')"></div>`; }
function isFile(p) { return typeof p === 'string' && p.length > 0 && p[0] !== '('; }
function mediaUrl(p) { return '/media/' + S.exp.id + '/' + p.split('/').map(encodeURIComponent).join('/'); }
const NUM = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
function fmtSize(b) {
  if (b == null) return '';
  if (b < 1024) return b + ' B';
  if (b < 1048576) return NUM.format(b / 1024) + ' KB';
  if (b < 1073741824) return NUM.format(b / 1048576) + ' MB';
  return NUM.format(b / 1073741824) + ' GB';
}
function fmtDur(s) {
  s = Math.round(s || 0);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`;
}
function fmtDurLong(s) {
  s = Math.round(s || 0);
  if (s < 60) return s + ' s';
  const m = Math.floor(s / 60), x = s % 60;
  if (m < 60) return m + ' min' + (x ? ' ' + x + ' s' : '');
  return Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
}
function fmtPeriod(s) {
  if (!s) return 'off';
  const units = [[31536000, 'year'], [2592000, 'month'], [604800, 'week'], [86400, 'day'], [3600, 'hour'], [60, 'minute'], [1, 'second']];
  for (const [u, a] of units) if (s >= u && s % u === 0 && (u > 1 || s < 60)) { const n = s / u; return n + ' ' + a + (n === 1 ? '' : 's'); }
  return fmtDurLong(s);
}
const plural = (n, one, many) => n.toLocaleString() + ' ' + (n === 1 ? one : many);

/* dates follow the system locale */
const DF = {
  time: new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }),
  day: new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long' }),
  dayYear: new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' }),
  wday: new Intl.DateTimeFormat(undefined, { weekday: 'short' }),
  short: new Intl.DateTimeFormat(undefined, { day: '2-digit', month: '2-digit', year: '2-digit' }),
  full: new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  monShort: new Intl.DateTimeFormat(undefined, { month: 'short' }),
};
function pd(m) { return new Date(m.date); }
function fmtTime(d) { return DF.time.format(d); }
function dayKey(d) { return d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate(); }
function fmtDay(d) {
  const now = new Date();
  if (dayKey(d) === dayKey(now)) return 'Today';
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (dayKey(d) === dayKey(y)) return 'Yesterday';
  return (d.getFullYear() !== now.getFullYear() ? DF.dayYear : DF.day).format(d);
}
function fmtFull(d) { return DF.full.format(d); }
function fmtListDate(d) {
  const now = new Date();
  if (dayKey(d) === dayKey(now)) return fmtTime(d);
  const diff = (now - d) / 86400000;
  if (diff < 6.5 && diff > 0) return DF.wday.format(d);
  return DF.short.format(d);
}
function exportDateObj(s) { const m = String(s).match(/(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
function fmtExportDate(s) { const d = exportDateObj(s); return d ? DF.dayYear.format(d) : s; }

/* ======================================================== message text */
function entitiesOf(m) {
  if (Array.isArray(m.text_entities)) return m.text_entities;
  if (typeof m.text === 'string') return m.text ? [{ type: 'plain', text: m.text }] : [];
  if (Array.isArray(m.text)) return m.text.map(p => typeof p === 'string' ? { type: 'plain', text: p } : p);
  return [];
}
function plainText(m) {
  if (m._pt !== undefined) return m._pt;
  let t = entitiesOf(m).map(e => e.text || '').join('');
  if (m.poll) t += (t ? ' ' : '') + m.poll.question + ' ' + (m.poll.answers || []).map(a => a.text).join(' ');
  if (m.file_name) t += (t ? ' ' : '') + m.file_name;
  if (m.title && m.media_type === 'audio_file') t += ' ' + m.title + ' ' + (m.performer || '');
  return (m._pt = t);
}
function lowText(m) { return m._lt !== undefined ? m._lt : (m._lt = plainText(m).toLowerCase()); }

function safeHref(h) {
  h = String(h || '').trim();
  if (/^(https?|mailto|tel|tg|ftp):/i.test(h)) return h;
  if (/^[\w.-]+\.[a-z]{2,}/i.test(h)) return 'http://' + h;
  return null;
}
function renderEntity(e) {
  const t = esc(e.text);
  switch (e.type) {
    case 'plain': return t;
    case 'bold': return '<b>' + t + '</b>';
    case 'italic': return '<i>' + t + '</i>';
    case 'underline': return '<u>' + t + '</u>';
    case 'strikethrough': return '<s>' + t + '</s>';
    case 'code': return '<code>' + t + '</code>';
    case 'pre': return '<pre>' + t + '</pre>';
    case 'blockquote': return '<blockquote>' + t + '</blockquote>';
    case 'spoiler': return '<span class="spoiler" title="Spoiler: click to reveal">' + t + '</span>';
    case 'link': { const h = safeHref(e.text); return h ? `<a href="${esc(h)}" target="_blank" rel="noopener">${t}</a>` : t; }
    case 'text_link': { const h = safeHref(e.href); return h ? `<a href="${esc(h)}" target="_blank" rel="noopener" title="${esc(e.href)}">${t}</a>` : t; }
    case 'email': return `<a href="mailto:${esc(e.text)}">${t}</a>`;
    case 'phone': return `<a href="tel:${esc(String(e.text).replace(/[^\d+]/g, ''))}">${t}</a>`;
    case 'mention': return `<a href="https://t.me/${esc(String(e.text).replace(/^@/, ''))}" target="_blank" rel="noopener">${t}</a>`;
    case 'mention_name': case 'hashtag': case 'cashtag': case 'bot_command': return '<span class="ent">' + t + '</span>';
    default: return t;
  }
}
function renderText(m) { return entitiesOf(m).map(renderEntity).join(''); }

const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|‍|️|⃣|[#*0-9]⃣|\s)+$/u;
function bigEmojiCount(m) {
  const t = plainText(m).trim();
  if (!t || t.length > 40 || !EMOJI_ONLY.test(t) || /\d/.test(t.replace(/\d⃣/g, ''))) return 0;
  let n = 0;
  try { n = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(t.replace(/\s/g, ''))].length; } catch { n = 4; }
  return n <= 3 ? n : 0;
}

/* ======================================================== names / summaries */
const CHAT_TYPES = {
  personal_chat: 'private chat', bot_chat: 'bot', saved_messages: 'saved messages', replies: 'replies', verification_codes: 'verification codes',
  private_group: 'group', private_supergroup: 'supergroup', public_supergroup: 'public supergroup',
  private_channel: 'private channel', public_channel: 'public channel',
};
function isGroupType(t) { return /group|channel/.test(t || ''); }
function isChannelType(t) { return /channel/.test(t || ''); }
function chatName(c) {
  if (c.type === 'saved_messages') return 'Saved Messages';
  if (c.type === 'replies') return 'Replies';
  if (c.name) return c.name;
  if (c.type === 'personal_chat') return 'Deleted Account';
  return 'Unnamed chat';
}
function mediaLabel(m) {
  if (m.photo !== undefined) return 'Photo';
  switch (m.media_type) {
    case 'sticker': return (m.sticker_emoji ? m.sticker_emoji + ' ' : '') + 'Sticker';
    case 'voice_message': return 'Voice message';
    case 'video_message': return 'Video message';
    case 'video_file': return 'Video';
    case 'animation': return 'GIF';
    case 'audio_file': return '🎵 ' + ([m.performer, m.title].filter(Boolean).join(' – ') || m.file_name || 'Audio');
  }
  if (m.file !== undefined) return '📎 ' + (m.file_name || 'File');
  if (m.location_information) return m.live_location_period_seconds ? 'Live location' : (m.place_name ? '📍 ' + m.place_name : 'Location');
  if (m.poll) return '📊 ' + m.poll.question;
  if (m.contact_information) return 'Contact';
  if (m.game_title) return '🎮 ' + m.game_title;
  if (m.invoice_information) return 'Invoice';
  if (m.dice) return m.dice.emoji || '🎲';
  return '';
}
function senderName(m) { return m.from || m.actor || (m.from_id ? 'Unknown user' : 'Deleted Account'); }

function serviceHtml(m, chat, plain) {
  const a = plain ? senderName(m) : `<b>${esc(senderName(m))}</b>`;
  const q = s => plain ? '“' + s + '”' : '“' + esc(s) + '”';
  const list = arr => esc((arr || []).map(x => x || 'Deleted Account').join(', '));
  const self = () => (m.members || []).length === 1 && m.members[0] === senderName(m);
  switch (m.action) {
    case 'create_group': return `${a} created the group ${q(m.title || '')}`;
    case 'create_channel': return `Channel ${q(m.title || '')} created`;
    case 'migrate_to_supergroup': return 'The group was upgraded to a supergroup';
    case 'migrate_from_group': return `Supergroup created from the group ${q(m.title || '')}`;
    case 'invite_members': return self() ? `${a} joined the group` : `${a} added ${list(m.members)}`;
    case 'remove_members': return self() ? `${a} left the group` : `${a} removed ${list(m.members)}`;
    case 'join_group_by_link': return `${a} joined the group via invite link`;
    case 'join_group_by_request': return `${a} was accepted into the group`;
    case 'edit_group_title': return `${a} changed the group name to ${q(m.title || '')}`;
    case 'edit_group_photo': return `${a} changed the group photo`;
    case 'delete_group_photo': return `${a} removed the group photo`;
    case 'pin_message': return plain ? `${a} pinned a message` : `${a} pinned <span class="lnk" data-jump="${m.message_id}">a message</span>`;
    case 'joined_telegram': return `${a} joined Telegram`;
    case 'clear_history': return 'History cleared';
    case 'set_messages_ttl': return `${a} set auto-delete: ${fmtPeriod(m.period != null ? m.period : m.period_seconds)}`;
    case 'topic_created': return `${a} created the topic ${q(m.title || '')}`;
    case 'topic_edit': return `${a} edited the topic` + (m.new_title ? ' to ' + q(m.new_title) : '');
    case 'phone_call': return callText(m).title;
    case 'group_call': return `${a} started a voice chat` + (m.duration_seconds ? ' (' + fmtDurLong(m.duration_seconds) + ')' : '');
    case 'invite_to_group_call': return `${a} invited ${list(m.members)} to the voice chat`;
    case 'score_in_game': return `${a} scored ${m.score}`;
    case 'take_screenshot': return `${a} took a screenshot`;
    case 'allow_sending_messages': return `${a} allowed sending messages`;
    case 'requested_phone_number': case 'send_phone_number': return `${a} shared their phone number`;
    case 'boost_apply': return `${a} boosted the group`;
    case 'gift_premium': case 'send_premium_gift': return `${a} gifted Telegram Premium`;
    case 'suggest_profile_photo': return `${a} suggested a profile photo`;
    case 'set_chat_wallpaper': case 'set_same_chat_wallpaper': return `${a} changed the chat wallpaper`;
    default: return `${a}: ${esc(String(m.action || 'action').replace(/_/g, ' '))}`;
  }
}
function callText(m) {
  const out = (m.actor_id || m.from_id) === S.meId;
  const missed = m.discard_reason === 'missed' || m.discard_reason === 'busy';
  let title = out ? 'Outgoing call' : 'Incoming call';
  if (missed) title = out ? (m.discard_reason === 'busy' ? 'Declined call' : 'Cancelled call') : 'Missed call';
  return { out, missed, title, sub: m.duration_seconds ? fmtDurLong(m.duration_seconds) : '' };
}
function summary(m, chat) {
  if (m.type === 'service') return { media: '', text: serviceHtml(m, chat, true) };
  const label = mediaLabel(m);
  const t = plainText(m).replace(/\s+/g, ' ').trim();
  if (m.poll || m.media_type === 'audio_file' || (m.file !== undefined && !m.media_type && m.photo === undefined)) {
    const cap = entitiesOf(m).map(e => e.text).join('').replace(/\s+/g, ' ').trim();
    return { media: label, text: !m.poll && cap ? ', ' + cap : '' };
  }
  if (label) return { media: label + (t ? ', ' : ''), text: t };
  return { media: '', text: t };
}

/* ======================================================== startup / exports */
async function api(path, opts) {
  const r = await fetch(path, opts);
  if (!r.ok) { let e = 'Error ' + r.status; try { e = (await r.json()).error || e; } catch { } throw new Error(e); }
  return r.json();
}
function setExports(j) { S.root = j.root; S.exports = j.exports; }

async function init() {
  applyTheme(localStorage.getItem('tv.theme') === 'dark');
  const ping = () => fetch('/api/ping').catch(() => { });
  ping(); setInterval(ping, 20000);
  bindUi();
  try { setExports(await api('/api/exports')); } catch (e) { showPicker(); $('#root-error').textContent = e.message; return; }
  if (S.exports.length === 1) loadExport(S.exports[0]);
  else showPicker();
}

function showPicker(cancelable) {
  $('#picker').classList.remove('hidden');
  $('#picker-cancel').classList.toggle('hidden', !cancelable);
  $('#root-input').value = S.root || '';
  $('#root-error').textContent = '';
  renderPickerList();
}
function renderPickerList() {
  const last = localStorage.getItem('tv.lastExport');
  const el = $('#picker-list');
  if (!S.exports.length) {
    el.innerHTML = `<div class="picker-empty">No exports found in this folder.<br>Enter the folder that contains your exports (folders with a <code>result.json</code> file).</div>`;
    return;
  }
  el.innerHTML = S.exports.map((e, i) => {
    const d = exportDateObj(e.date);
    const badge = d ? `${d.getDate()}<br>${esc(DF.monShort.format(d))}` : '?';
    const sel = S.exp ? S.exp.id === e.id : e.id === last;
    return `<button class="picker-item ${sel ? 'last' : ''}" data-i="${i}">
      <div class="pi-ic">${badge}</div>
      <div><div class="pi-title">Export of ${esc(fmtExportDate(e.date))}</div>
      <div class="pi-sub">${esc(e.name)} · ${fmtSize(e.size)} of data</div></div></button>`;
  }).join('');
}
async function applyRoot() {
  const v = $('#root-input').value.trim();
  $('#root-error').textContent = '';
  try { setExports(await api('/api/root', { method: 'POST', body: v })); renderPickerList(); }
  catch (e) { $('#root-error').textContent = e.message; }
}

async function loadExport(e) {
  $('#picker').classList.add('hidden');
  $('#loading').classList.remove('hidden');
  $('#loading-text').textContent = 'Loading export of ' + fmtExportDate(e.date) + '…';
  try {
    const r = await fetch('/api/data/' + e.id);
    if (!r.ok) throw new Error('Cannot read result.json (' + r.status + ')');
    const data = await r.json();
    S.exp = e; S.data = data;
    localStorage.setItem('tv.lastExport', e.id);
    const pi = data.personal_information || {};
    S.meId = 'user' + (pi.user_id || '');
    S.meName = [pi.first_name, pi.last_name].filter(Boolean).join(' ');
    buildChats();
    S.folder = 'all'; S.chat = null;
    $('#search').value = '';
    renderFolders(); renderChatList(); renderDrawer();
    $('#chat').classList.add('hidden'); $('#empty').classList.remove('hidden');
    document.title = 'Telegram Export Viewer – ' + fmtExportDate(e.date);
    $('#app').classList.remove('hidden');
    // deep link: #chat=<index>&i=<message index>
    const hm = location.hash.match(/chat=(\d+)/), hi = location.hash.match(/[&#]i=(\d+)/);
    const lastChat = localStorage.getItem('tv.lastChat.' + e.id);
    if (hm && S.chats[Number(hm[1])]) openChat(S.chats[Number(hm[1])], hi ? Number(hi[1]) : undefined);
    else if (lastChat && S.byKey.has(lastChat)) openChat(S.byKey.get(lastChat));
  } catch (err) {
    showPicker(!!S.data);
    $('#root-error').textContent = err.message;
  } finally {
    $('#loading').classList.add('hidden');
  }
}

function buildChats() {
  const d = S.data, list = [];
  const add = (arr, left) => (arr || []).forEach(c => {
    const msgs = c.messages || [];
    const last = msgs[msgs.length - 1];
    list.push({
      key: (left ? 'L' : 'C') + c.id + '_' + list.length, id: c.id, type: c.type, name: chatName(c), left, msgs,
      last, lastTs: last ? Number(last.date_unixtime) || +pd(last) / 1000 : 0, idx: null, gallery: null,
    });
  });
  add(d.chats && d.chats.list, false);
  add(d.left_chats && d.left_chats.list, true);
  list.sort((a, b) => b.lastTs - a.lastTs);
  S.chats = list;
  S.byKey = new Map(list.map(c => [c.key, c]));
}
function chatIndex(chat) {
  if (!chat.idx) { chat.idx = new Map(); chat.msgs.forEach((m, i) => chat.idx.set(m.id, i)); }
  return chat.idx;
}

/* ======================================================== chat list */
const FOLDERS = [
  ['all', 'All', c => !c.left],
  ['personal', 'Personal', c => !c.left && !isGroupType(c.type)],
  ['groups', 'Groups', c => !c.left && isGroupType(c.type) && !isChannelType(c.type)],
  ['channels', 'Channels', c => !c.left && isChannelType(c.type)],
  ['left', 'Left', c => c.left],
];
function renderFolders() {
  $('#folders').innerHTML = FOLDERS.map(([k, label, f]) => {
    const n = S.chats.filter(f).length;
    if (!n && k !== 'all') return '';
    return `<button class="folder ${S.folder === k ? 'active' : ''}" data-f="${k}">${label}<span class="cnt">${n}</span></button>`;
  }).join('');
}
function chatAvatar(c, cls = '') {
  if (c.type === 'saved_messages') return `<div class="avatar ${cls}" style="background:linear-gradient(#72d5fd,#2a9ef1)">${IC.bookmark}</div>`;
  if (c.type === 'personal_chat' && !c.name) return `<div class="avatar ${cls}" style="background:#9aa5b0">${IC.ghost}</div>`;
  return avatarHtml(c.id, c.name, cls);
}
function chatItemHtml(c, q) {
  const s = c.last ? summary(c.last, c) : { media: '', text: '' };
  let from = '';
  if (c.last && c.last.type !== 'service') {
    if (c.last.from_id === S.meId) from = 'You';
    else if (isGroupType(c.type) && !isChannelType(c.type)) from = (c.last.from || '').split(' ')[0];
  }
  const icon = isChannelType(c.type) ? IC.channel : isGroupType(c.type) ? IC.group : c.type === 'bot_chat' ? IC.bot : '';
  const name = q ? highlight(c.name, q) : esc(c.name);
  return `<div class="chat-item ${S.chat === c ? 'active' : ''}" data-key="${esc(c.key)}">
    ${chatAvatar(c)}
    <div class="ci-body">
      <div class="ci-top"><span class="ci-name">${icon}<span>${name}</span></span>${c.left ? '<span class="ci-tag">left</span>' : ''}<span class="ci-date">${c.last ? fmtListDate(pd(c.last)) : ''}</span></div>
      <div class="ci-bottom"><span class="ci-prev">${from ? `<span class="ci-from">${esc(from)}: </span>` : ''}${s.media ? `<span class="ci-media">${esc(s.media)}</span>` : ''}${esc(s.text)}</span></div>
    </div></div>`;
}
function highlight(text, q) {
  const lt = text.toLowerCase(), out = [];
  let i = 0, j;
  while (q && (j = lt.indexOf(q, i)) >= 0) { out.push(esc(text.slice(i, j)), '<mark>', esc(text.slice(j, j + q.length)), '</mark>'); i = j + q.length; }
  out.push(esc(text.slice(i)));
  return out.join('');
}
function renderChatList() {
  const q = $('#search').value.trim().toLowerCase();
  const el = $('#chat-list');
  $('#search-clear').classList.toggle('hidden', !q);
  $('#folders').classList.toggle('hidden', !!q);
  if (!q) {
    const f = FOLDERS.find(x => x[0] === S.folder)[2];
    const list = S.chats.filter(f);
    el.innerHTML = list.length ? list.map(c => chatItemHtml(c)).join('') : '<div class="picker-empty">No chats</div>';
    return;
  }
  const chats = S.chats.filter(c => c.name.toLowerCase().includes(q));
  const res = [];
  const LIMIT = 400;
  let total = 0;
  for (const c of S.chats) {
    for (let i = c.msgs.length - 1; i >= 0; i--) {
      const m = c.msgs[i];
      if (m.type === 'service') continue;
      if (lowText(m).includes(q)) { total++; if (res.length < LIMIT * 3) res.push([c, i, m]); }
    }
  }
  res.sort((a, b) => (Number(b[2].date_unixtime) || 0) - (Number(a[2].date_unixtime) || 0));
  const shown = res.slice(0, LIMIT);
  let h = '';
  if (chats.length) h += '<div class="list-title">Chats</div>' + chats.map(c => chatItemHtml(c, q)).join('');
  h += `<div class="list-title">Messages${total ? ' (' + total.toLocaleString() + (total > LIMIT ? ', showing the ' + LIMIT + ' most recent' : '') + ')' : ''}</div>`;
  if (!shown.length) h += '<div class="picker-empty">No messages found</div>';
  h += shown.map(([c, i, m]) => {
    const t = plainText(m).replace(/\s+/g, ' ');
    const p = t.toLowerCase().indexOf(q);
    const start = Math.max(0, p - 30);
    const snip = (start ? '…' : '') + t.slice(start, p + q.length + 120);
    const who = m.from_id === S.meId ? 'You' : (isGroupType(c.type) ? (m.from || '') : '');
    return `<div class="result" data-key="${esc(c.key)}" data-i="${i}">${chatAvatar(c, 'md')}
      <div class="r-body"><div class="r-top"><span class="r-chat">${esc(c.name)}</span><span class="r-date">${fmtListDate(pd(m))}</span></div>
      <div class="r-snip">${who ? '<b>' + esc(who) + ': </b>' : ''}${highlight(snip, q)}</div></div></div>`;
  }).join('');
  el.innerHTML = h;
}

/* ======================================================== opening a chat */
function openChat(c, targetIdx, markQ) {
  if (!c) return;
  stopAudio();
  const changed = S.chat !== c;
  S.chat = c;
  localStorage.setItem('tv.lastChat.' + S.exp.id, c.key);
  $$('.chat-item').forEach(el => el.classList.toggle('active', el.dataset.key === c.key));
  $('#empty').classList.add('hidden');
  $('#chat').classList.remove('hidden');
  $('#ch-avatar').outerHTML = chatAvatar(c, 'md').replace('class="avatar', 'id="ch-avatar" class="avatar');
  $('#ch-name').textContent = c.name;
  const n = c.msgs.filter(m => m.type !== 'service').length;
  let sub = (CHAT_TYPES[c.type] || c.type || '') + ' · ' + plural(n, 'message', 'messages');
  if (isGroupType(c.type) && !isChannelType(c.type)) {
    const people = new Set(c.msgs.map(m => m.from_id || m.actor_id).filter(Boolean));
    sub += ' · ' + plural(people.size, 'active member', 'active members');
  }
  if (c.left) sub += ' · left';
  $('#ch-sub').textContent = sub;
  if (changed) closeFind();
  S.mark = markQ || '';
  const N = c.msgs.length;
  if (targetIdx != null) jumpTo(targetIdx, markQ);
  else renderWindow(Math.max(0, N - WINDOW), N, { bottom: true });
}

function jumpTo(idx, markQ) {
  const c = S.chat, N = c.msgs.length;
  S.mark = markQ || S.mark;
  if (idx >= S.lo && idx < S.hi) { scrollToIdx(idx, true); return; }
  const lo = Math.max(0, idx - Math.floor(WINDOW / 2));
  const hi = Math.min(N, lo + WINDOW);
  renderWindow(Math.max(0, Math.min(lo, hi - WINDOW)), hi, { target: idx });
}
function jumpToId(id) {
  const i = chatIndex(S.chat).get(Number(id));
  if (i == null) { toast('This message is not included in the export'); return; }
  jumpTo(i);
}
function scrollToIdx(idx, flash) {
  const box = $('#messages');
  const row = $(`#msg-inner [data-idx="${idx}"]`);
  if (!row) return;
  box.scrollTop += row.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2 + row.offsetHeight / 2;
  if (flash) {
    row.classList.remove('flash'); void row.offsetWidth; row.classList.add('flash');
    if (S.mark) markInRow(row, S.mark);
  }
  updateToBottom();
}
function markInRow(row, q) {
  $$('.text', row).forEach(t => {
    const w = document.createTreeWalker(t, NodeFilter.SHOW_TEXT), nodes = [];
    while (w.nextNode()) nodes.push(w.currentNode);
    nodes.forEach(n => {
      const lt = n.nodeValue.toLowerCase();
      let i = lt.indexOf(q);
      if (i < 0) return;
      const frag = document.createDocumentFragment();
      let last = 0;
      while (i >= 0) {
        frag.appendChild(document.createTextNode(n.nodeValue.slice(last, i)));
        const mk = document.createElement('mark'); mk.textContent = n.nodeValue.slice(i, i + q.length); frag.appendChild(mk);
        last = i + q.length; i = lt.indexOf(q, last);
      }
      frag.appendChild(document.createTextNode(n.nodeValue.slice(last)));
      n.parentNode.replaceChild(frag, n);
    });
  });
}

/* ======================================================== message rendering */
function renderWindow(lo, hi, opt = {}) {
  const box = $('#messages'), inner = $('#msg-inner');
  let anchorIdx = null, anchorOff = 0;
  if (opt.anchor) {
    const top = box.getBoundingClientRect().top;
    for (const row of inner.querySelectorAll('[data-idx]')) {
      const r = row.getBoundingClientRect();
      if (r.bottom > top) { anchorIdx = row.dataset.idx; anchorOff = r.top - top; break; }
    }
  }
  S.busy = true;
  S.lo = lo; S.hi = hi;
  inner.innerHTML = buildHtml(S.chat, lo, hi);
  if (anchorIdx != null) {
    const row = inner.querySelector(`[data-idx="${anchorIdx}"]`);
    if (row) box.scrollTop += row.getBoundingClientRect().top - box.getBoundingClientRect().top - anchorOff;
  } else if (opt.bottom) {
    box.scrollTop = box.scrollHeight;
  } else if (opt.target != null) {
    box.scrollTop = 0;
    scrollToIdx(opt.target, true);
  }
  updateToBottom();
  requestAnimationFrame(() => { S.busy = false; });
}

function onScroll() {
  if (S.busy || !S.chat) return;
  const box = $('#messages'), N = S.chat.msgs.length;
  if (box.scrollTop < 600 && S.lo > 0) {
    const lo = Math.max(0, S.lo - CHUNK);
    renderWindow(lo, Math.min(S.hi, lo + MAXWIN), { anchor: true });
  } else if (box.scrollHeight - box.scrollTop - box.clientHeight < 600 && S.hi < N) {
    const hi = Math.min(N, S.hi + CHUNK);
    renderWindow(Math.max(S.lo, hi - MAXWIN), hi, { anchor: true });
  }
  updateToBottom();
}
function updateToBottom() {
  const box = $('#messages');
  const atEnd = S.chat && S.hi >= S.chat.msgs.length && box.scrollHeight - box.scrollTop - box.clientHeight < 200;
  $('#to-bottom').classList.toggle('hidden', !!atEnd);
}

function sameGroup(a, b) {
  if (!a || !b || a.type !== 'message' || b.type !== 'message') return false;
  if (a.from_id !== b.from_id) return false;
  const da = pd(a), db = pd(b);
  if (dayKey(da) !== dayKey(db)) return false;
  return Math.abs(db - da) < 600000;
}

function buildHtml(c, lo, hi) {
  const isGroup = isGroupType(c.type) && !isChannelType(c.type);
  const out = [];
  if (lo > 0) out.push('<div class="load-more">Loading earlier messages…</div>');
  else if (!c.msgs.length) out.push('<div class="service"><span>No messages in this chat</span></div>');
  let prevDay = null;
  for (let i = lo; i < hi; i++) {
    const m = c.msgs[i], d = pd(m), dk = dayKey(d);
    if (dk !== prevDay) { out.push(`${prevDay !== null ? '</div>' : ''}<div class="day"><div class="date-sep"><span>${fmtDay(d)}</span></div>`); prevDay = dk; }
    if (m.type === 'service' && m.action !== 'phone_call') { out.push(serviceRow(m, c, i)); continue; }
    const prev = c.msgs[i - 1], next = c.msgs[i + 1];
    const first = !sameGroup(prev, m), last = !sameGroup(m, next);
    out.push(messageRow(m, c, i, first, last, isGroup));
  }
  if (prevDay !== null) out.push('</div>');
  if (hi < c.msgs.length) out.push('<div class="load-more">Loading newer messages…</div>');
  return out.join('');
}

function serviceRow(m, c, i) {
  let extra = '';
  if (m.action === 'edit_group_photo' && isFile(m.photo)) extra = `<img class="sv-photo" src="${mediaUrl(m.photo)}" data-view="${i}" loading="lazy">`;
  return `<div class="service" data-idx="${i}" title="${esc(fmtFull(pd(m)))}"><span>${serviceHtml(m, c, false)}</span>${extra}</div>`;
}

function metaHtml(m, out, over) {
  const d = pd(m);
  let tip = fmtFull(d);
  if (m.edited) tip += '\nEdited: ' + fmtFull(new Date(m.edited));
  if (m.forwarded_from && m.forwarded_date) tip += '\nOriginal: ' + fmtFull(new Date(m.forwarded_date));
  return `<span class="meta${over ? ' over' : ''}" title="${esc(tip)}">${m.edited ? 'edited ' : ''}${fmtTime(d)}${out ? IC.checks : ''}</span>`;
}

function dims(w, h, maxW = 420, maxH = 460, minW = 140) {
  w = Number(w) || 0; h = Number(h) || 0;
  if (!w || !h) return { w: 320, h: 240 };
  const s = Math.min(maxW / w, maxH / h, 1);
  let W = w * s, H = h * s;
  if (W < minW) { H = H * (minW / W); W = minW; if (H > maxH) H = maxH; }
  return { w: Math.round(W), h: Math.round(H) };
}

function messageRow(m, c, i, first, last, isGroup) {
  const out = (m.from_id || m.actor_id) === S.meId;
  const side = out ? 'out' : 'in';
  const showAv = isGroup && !out;
  const cls = [], headParts = [];
  let body = '';
  const isCall = m.type === 'service' && m.action === 'phone_call';

  // header
  if (showAv && first && !isCall) headParts.push(`<div class="sender" style="color:${nameColor(m.from_id)}">${esc(senderName(m))}</div>`);
  if (m.forwarded_from || m.forwarded_from_id || m.saved_from) {
    headParts.push(`<div class="fwd">Forwarded from <b>${esc(m.forwarded_from || m.saved_from || 'Unknown user')}</b></div>`);
  }
  if (m.via_bot) headParts.push(`<div class="via">via ${esc(m.via_bot)}</div>`);
  if (m.reply_to_message_id) headParts.push(replyHtml(m, c));

  // body
  let mediaOnly = false, special = '';
  const hasText = entitiesOf(m).some(e => e.text);
  const textHtml = hasText ? `<div class="text">${renderText(m)}` : '';

  if (isCall) {
    const ct = callText(m);
    body = `<div class="call"><div class="call-ic">${IC.phone}</div><div><div class="call-title">${ct.title}</div><div class="call-sub ${ct.missed ? 'missed' : ''}">${ct.out ? '↗' : '↙'} ${ct.sub || fmtTime(pd(m))}</div></div></div>`;
  } else if (m.photo !== undefined) {
    if (isFile(m.photo)) {
      const dm = dims(m.width, m.height);
      body = `<div class="media-box" style="width:${dm.w}px;height:${dm.h}px" data-view="${i}"><img src="${mediaUrl(m.photo)}" loading="lazy" alt=""></div>`;
      cls.push('has-media'); mediaOnly = !hasText && !headParts.length && !m.reactions;
    } else body = missingHtml('Photo not included in the export', m.photo);
  } else if (m.media_type === 'sticker') {
    special = 'sticker';
    const f = isFile(m.file) ? m.file : null, th = isFile(m.thumbnail) ? m.thumbnail : null;
    const dm = dims(m.width || 512, m.height || 512, 200, 200, 40);
    let inner;
    if (f && /\.webm$/i.test(f)) inner = `<video src="${mediaUrl(f)}" autoplay loop muted playsinline style="width:${dm.w}px;height:${dm.h}px"></video>`;
    else if (f && /\.(webp|png|jpe?g|gif)$/i.test(f)) inner = `<img src="${mediaUrl(f)}" loading="lazy" style="width:${dm.w}px;height:${dm.h}px" alt="${esc(m.sticker_emoji || '')}">`;
    else if (th) inner = `<img src="${mediaUrl(th)}" loading="lazy" style="width:${dm.w}px;height:${dm.h}px" alt="${esc(m.sticker_emoji || '')}" title="Animated sticker (preview)">`;
    else inner = `<div class="sticker-emoji">${esc(m.sticker_emoji || '🙂')}</div>`;
    body = `<div class="sticker-wrap">${inner}${metaHtml(m, out, true)}</div>`;
  } else if (m.media_type === 'voice_message') {
    body = isFile(m.file) ? voiceHtml(m, i) : missingHtml('Voice message not included', m.file);
  } else if (m.media_type === 'video_message') {
    if (isFile(m.file)) {
      body = `<div class="media-box round" style="width:240px;height:240px" data-view="${i}">${isFile(m.thumbnail) ? `<img src="${mediaUrl(m.thumbnail)}" loading="lazy">` : `<video src="${mediaUrl(m.file)}" preload="metadata" muted></video>`}<div class="play">${IC.play}</div><span class="dur">${fmtDur(m.duration_seconds)}</span></div>`;
      special = 'round';
    } else body = missingHtml('Video message not included', m.file);
  } else if (m.media_type === 'video_file' || m.media_type === 'animation') {
    const anim = m.media_type === 'animation';
    if (isFile(m.file)) {
      const dm = dims(m.width, m.height);
      const inner = anim
        ? `<video src="${mediaUrl(m.file)}" autoplay loop muted playsinline preload="metadata"></video>`
        : (isFile(m.thumbnail) ? `<img src="${mediaUrl(m.thumbnail)}" loading="lazy">` : `<video src="${mediaUrl(m.file)}#t=0.1" preload="metadata" muted></video>`) + `<div class="play">${IC.play}</div>`;
      body = `<div class="media-box" style="width:${dm.w}px;height:${dm.h}px" data-view="${i}">${inner}<span class="dur">${anim ? 'GIF' : fmtDur(m.duration_seconds)}</span></div>`;
      cls.push('has-media'); mediaOnly = !hasText && !headParts.length && !m.reactions;
    } else body = missingHtml((anim ? 'GIF' : 'Video') + ' not included in the export', m.file);
  } else if (m.media_type === 'audio_file') {
    const title = [m.performer, m.title].filter(Boolean).join(' – ') || m.file_name || 'Audio';
    body = isFile(m.file)
      ? `<div class="audio-title">🎵 ${esc(title)}</div><audio class="inline" controls preload="none" src="${mediaUrl(m.file)}"></audio><div class="doc-size">${fmtDur(m.duration_seconds)} · ${fmtSize(m.file_size)}</div>`
      : missingHtml('Audio not included: ' + title, m.file);
  } else if (m.file !== undefined) {
    const name = m.file_name || (isFile(m.file) ? m.file.split('/').pop() : 'File');
    const ext = (name.split('.').pop() || 'FILE').slice(0, 4).toUpperCase();
    body = isFile(m.file)
      ? `<a class="doc" href="${mediaUrl(m.file)}" target="_blank" rel="noopener" title="Open file"><div class="doc-ic">${esc(ext)}</div><div><div class="doc-name">${esc(name)}</div><div class="doc-size">${fmtSize(m.file_size)}</div></div></a>`
      : missingHtml('File not included: ' + name + (m.file_size ? ' (' + fmtSize(m.file_size) + ')' : ''), m.file);
  } else if (m.location_information) {
    const L = m.location_information;
    const url = `https://www.openstreetmap.org/?mlat=${L.latitude}&mlon=${L.longitude}#map=16/${L.latitude}/${L.longitude}`;
    const title = m.place_name || (m.live_location_period_seconds ? 'Live location' : 'Location');
    body = `<a class="loc" href="${url}" target="_blank" rel="noopener" title="Open in OpenStreetMap"><div class="loc-map">${IC.pin}</div><div class="loc-title">${esc(title)}</div><div class="loc-sub">${esc(m.address || (L.latitude.toFixed(5) + ', ' + L.longitude.toFixed(5)))}${m.live_location_period_seconds ? ' · for ' + fmtPeriod(m.live_location_period_seconds) : ''}</div></a>`;
  } else if (m.poll) {
    const P = m.poll, tot = P.total_voters || 0;
    body = `<div class="poll"><div class="poll-q">${esc(P.question)}</div><div class="poll-kind">${P.closed ? 'Final results' : 'Poll'}</div>` +
      (P.answers || []).map(a => { const pct = tot ? Math.round(a.voters / tot * 100) : 0; return `<div class="poll-a ${a.chosen ? 'chosen' : ''}"><div class="pa-top"><span class="pa-pct">${pct}%</span><span>${esc(a.text)}</span></div><div class="pa-track"><div class="pa-bar" style="width:${pct}%"></div></div></div>`; }).join('') +
      `<div class="poll-tot">${plural(tot, 'vote', 'votes')}</div></div>`;
  } else if (m.contact_information) {
    const C = m.contact_information, nm = [C.first_name, C.last_name].filter(Boolean).join(' ') || 'Contact';
    body = `<div class="contact">${avatarHtml(C.phone_number || nm, nm, 'md')}<div><div class="c-name">${esc(nm)}</div><div class="c-phone">${esc(C.phone_number || '')}</div></div></div>`;
  } else if (m.game_title) {
    body = `<div class="audio-title">🎮 ${esc(m.game_title)}</div><div class="doc-size">${esc(m.game_description || '')}</div>`;
  } else if (m.dice) {
    special = 'bigmoji';
  } else if (!hasText) {
    const lbl = mediaLabel(m);
    if (lbl) body = missingHtml(lbl, '');
  }

  // large emoji
  let big = 0;
  if (!body && !headParts.length && !m.reactions && hasText) big = bigEmojiCount(m);
  if (m.dice) big = 1;

  const tail = last && !mediaOnly && !special && !big;
  const rowCls = ['row', side, first ? 'first' : '', last ? 'last' : '', tail ? 'tail' : ''].filter(Boolean).join(' ');
  const av = showAv ? `<div class="av-slot">${last ? avatarHtml(m.from_id, senderName(m), 'md') : ''}</div>` : '';

  let bubble;
  if (special === 'sticker' || special === 'round') {
    bubble = `<div class="sticker-wrap-outer">${headParts.length ? `<div class="bubble has-head" style="margin-bottom:4px">${headParts.join('')}</div>` : ''}${body}${special === 'round' ? `<div style="text-align:right">${metaHtml(m, out, false)}</div><div class="clear"></div>` : ''}${reactionsHtml(m)}</div>`;
  } else if (big) {
    const txt = m.dice ? esc(m.dice.emoji || '🎲') + (m.dice.value != null ? ` <small style="font-size:14px">${m.dice.value}</small>` : '') : esc(plainText(m).trim());
    bubble = `<div class="bigmoji" style="font-size:${[0, 56, 46, 40][big] || 40}px">${txt}${metaHtml(m, out, true)}</div>`;
  } else {
    const head = headParts.join('');
    const meta = metaHtml(m, out, mediaOnly);
    let content;
    if (mediaOnly) content = body + meta;
    else if (textHtml) content = head + body + textHtml + meta + '</div><div class="clear"></div>';
    else content = head + body + `<div class="text">${meta}</div><div class="clear"></div>`;
    content += reactionsHtml(m);
    if (head) cls.push('has-head');
    if (mediaOnly) cls.push('media-only');
    bubble = `<div class="bubble ${cls.join(' ')}">${content}</div>`;
  }
  return `<div class="${rowCls}" data-idx="${i}" data-id="${m.id}">${av}${bubble}</div>`;
}

function missingHtml(label, raw) {
  return `<div class="missing" title="${esc(raw || '')}">${IC.noFile}<span>${esc(label)}${raw && raw[0] === '(' ? '<br><small>' + esc(raw.replace(/^\(|\)$/g, '')) + '</small>' : ''}</span></div>`;
}

function replyHtml(m, c) {
  const i = chatIndex(c).get(m.reply_to_message_id);
  if (i == null) return `<div class="reply" data-jump="${m.reply_to_message_id}"><div class="r-name">Message</div><div class="r-text">Not included in the export</div></div>`;
  const r = c.msgs[i];
  const s = summary(r, c);
  const name = r.from_id === S.meId ? (S.meName || 'You') : senderName(r);
  return `<div class="reply" data-jump="${r.id}"><div class="r-name" style="${r.from_id ? 'color:' + nameColor(r.from_id) : ''}">${esc(name)}</div><div class="r-text">${esc((s.media || '') + (s.text || '') || ' ')}</div></div>`;
}

function reactionsHtml(m) {
  if (!m.reactions || !m.reactions.length) return '';
  return '<div class="reactions">' + m.reactions.map(r => {
    const em = r.type === 'emoji' ? r.emoji : r.type === 'paid' ? '⭐' : r.type === 'custom_emoji' ? '✨' : '❔';
    const who = (r.recent || []).map(x => x.from || 'Unknown');
    const mine = (r.recent || []).some(x => x.from_id === S.meId);
    return `<span class="reaction ${mine ? 'mine' : ''}" title="${esc(who.join(', '))}"><span class="re">${esc(em)}</span>${r.count}</span>`;
  }).join('') + '</div>';
}

/* ---------- voice messages ---------- */
function waveBars(seed, n = 34) {
  let x = (Math.abs(seed) % 2147483647) || 1, out = '';
  for (let k = 0; k < n; k++) {
    x = (x * 48271) % 2147483647;
    const env = 0.45 + 0.55 * Math.sin(Math.PI * (k + 1) / (n + 1));
    const h = Math.max(3, Math.round((0.25 + (x / 2147483647) * 0.75) * env * 22));
    out += `<i style="height:${h}px"></i>`;
  }
  return out;
}
function voiceHtml(m, i) {
  const bars = waveBars(m.id || i);
  return `<div class="voice" data-src="${mediaUrl(m.file)}" data-dur="${m.duration_seconds || 0}">
    <button class="vplay" title="Play">${IC.play}</button>
    <div class="vbody"><div class="vwave"><div class="vbars">${bars}</div><div class="vprog"><div class="vbars">${bars}</div></div></div>
    <div class="vtime">${fmtDur(m.duration_seconds)}</div></div></div>`;
}
const player = { audio: new Audio(), el: null };
player.audio.addEventListener('timeupdate', () => updateVoice());
player.audio.addEventListener('ended', () => { const el = player.el; stopAudio(); if (el) $('.vprog', el).style.width = '0'; });
function updateVoice() {
  const el = player.el, a = player.audio;
  if (!el || !document.body.contains(el)) return;
  const dur = a.duration || Number(el.dataset.dur) || 1;
  $('.vprog', el).style.width = Math.min(100, a.currentTime / dur * 100) + '%';
  $('.vtime', el).textContent = fmtDur(a.currentTime) + ' / ' + fmtDur(dur);
}
function toggleVoice(el) {
  const a = player.audio;
  if (player.el === el && document.body.contains(el)) {
    if (a.paused) { a.play(); $('.vplay', el).innerHTML = IC.pause; } else { a.pause(); $('.vplay', el).innerHTML = IC.play; }
    return;
  }
  stopAudio();
  player.el = el;
  a.src = el.dataset.src;
  a.play().catch(() => toast('Unable to play this audio file'));
  $('.vplay', el).innerHTML = IC.pause;
}
function stopAudio() {
  player.audio.pause();
  if (player.el) {
    const b = $('.vplay', player.el); if (b) b.innerHTML = IC.play;
    const t = $('.vtime', player.el); if (t) t.textContent = fmtDur(Number(player.el.dataset.dur));
  }
  player.el = null;
}

/* ======================================================== media viewer */
function chatGallery(c) {
  if (c.gallery) return c.gallery;
  const g = [];
  c.msgs.forEach((m, i) => {
    if (isFile(m.photo)) g.push({ i, kind: 'photo', src: m.photo, m });
    else if ((m.media_type === 'video_file' || m.media_type === 'video_message' || m.media_type === 'animation') && isFile(m.file)) g.push({ i, kind: 'video', src: m.file, thumb: isFile(m.thumbnail) ? m.thumbnail : null, m });
  });
  return (c.gallery = g);
}
const V = { list: [], pos: 0, chat: null };
function openViewerForIdx(idx) {
  const c = S.chat, g = chatGallery(c);
  const p = g.findIndex(x => x.i === idx);
  if (p >= 0) { V.list = g; V.pos = p; V.chat = c; }
  else {
    const m = c.msgs[idx];
    if (!m || !isFile(m.photo)) return;
    V.list = [{ i: idx, kind: 'photo', src: m.photo, m }]; V.pos = 0; V.chat = c;
  }
  showViewer();
}
function openViewerList(list, pos) { V.list = list; V.pos = pos; V.chat = null; showViewer(); }
function showViewer() {
  const it = V.list[V.pos];
  if (!it) return;
  stopAudio();
  $('#viewer').classList.remove('hidden');
  $('#v-stage').innerHTML = it.kind === 'video'
    ? `<video src="${mediaUrl(it.src)}" controls autoplay ${it.m && it.m.media_type === 'animation' ? 'loop muted' : ''}></video>`
    : `<img src="${mediaUrl(it.src)}" alt="">`;
  const m = it.m || {};
  $('#v-from').textContent = it.title || (m.from_id === S.meId ? (S.meName || 'You') : senderName(m));
  $('#v-date').textContent = (it.date ? fmtFull(new Date(it.date)) : m.date ? fmtFull(pd(m)) : '') + (V.list.length > 1 ? `  ·  ${V.pos + 1} of ${V.list.length}` : '');
  $('#v-caption').textContent = m.date ? plainText(m) : '';
  $('#v-prev').classList.toggle('hidden', V.pos <= 0);
  $('#v-next').classList.toggle('hidden', V.pos >= V.list.length - 1);
  $('#v-goto').classList.toggle('hidden', !V.chat);
}
function closeViewer() { $('#viewer').classList.add('hidden'); $('#v-stage').innerHTML = ''; }
function viewerStep(d) { const p = V.pos + d; if (p >= 0 && p < V.list.length) { V.pos = p; showViewer(); } }

/* ======================================================== search in chat */
function openFind() { if (!S.chat) return; $('#find-bar').classList.remove('hidden'); $('#find-input').focus(); $('#find-input').select(); }
function closeFind() { $('#find-bar').classList.add('hidden'); S.find = { q: '', hits: [], pos: -1 }; $('#find-input').value = ''; $('#find-count').textContent = ''; S.mark = ''; }
function runFind() {
  const q = $('#find-input').value.trim().toLowerCase();
  if (!q) { S.find = { q: '', hits: [], pos: -1 }; $('#find-count').textContent = ''; return; }
  if (q !== S.find.q) {
    const hits = [];
    S.chat.msgs.forEach((m, i) => { if (m.type !== 'service' && lowText(m).includes(q)) hits.push(i); });
    S.find = { q, hits, pos: hits.length - 1 };
  }
  showFindHit();
}
function showFindHit() {
  const f = S.find;
  $('#find-count').textContent = f.hits.length ? `${f.hits.length - f.pos} of ${f.hits.length}` : 'No results';
  if (f.hits.length) { S.mark = f.q; jumpTo(f.hits[f.pos], f.q); }
}
function findStep(d) {
  const f = S.find;
  if (!f.hits.length) { runFind(); return; }
  f.pos = Math.max(0, Math.min(f.hits.length - 1, f.pos + d));
  showFindHit();
}

/* ======================================================== jump to date */
function jumpToDate(v) {
  if (!v || !S.chat) return;
  const [y, mo, d] = v.split('-').map(Number);
  const t = new Date(y, mo - 1, d).getTime();
  const msgs = S.chat.msgs;
  let idx = msgs.findIndex(m => +pd(m) >= t);
  if (idx < 0) idx = msgs.length - 1;
  if (idx >= 0) { S.mark = ''; jumpTo(idx); }
}

/* ======================================================== menu / dialogs */
function myPhotos() {
  return (S.data.profile_pictures || []).filter(p => isFile(p.photo)).slice().sort((a, b) => (b.date_unixtime || 0) - (a.date_unixtime || 0));
}
function renderDrawer() {
  const pi = S.data.personal_information || {};
  const ph = myPhotos()[0];
  $('#dr-avatar').outerHTML = (ph ? photoAvatar(mediaUrl(ph.photo), 'big') : avatarHtml(S.meId, S.meName, 'big')).replace('class="avatar', 'id="dr-avatar" class="avatar');
  $('#dr-name').textContent = S.meName || 'My account';
  $('#dr-phone').textContent = [pi.phone_number, pi.username].filter(Boolean).join(' · ');
  $('#dr-export').innerHTML = `Export of <b>${esc(fmtExportDate(S.exp.date))}</b><br>${esc(S.exp.path)}`;
}
function openDrawer() { $('#drawer').classList.add('open'); $('#drawer-back').classList.remove('hidden'); }
function closeDrawer() { $('#drawer').classList.remove('open'); $('#drawer-back').classList.add('hidden'); }
function openModal(title, html, wide) {
  $('#modal-title').textContent = title;
  $('#modal-body').innerHTML = html;
  $('#modal').classList.toggle('wide', !!wide);
  $('#modal-back').classList.remove('hidden');
}
function closeModal() { $('#modal-back').classList.add('hidden'); $('#modal-body').innerHTML = ''; }

function showProfile() {
  const pi = S.data.personal_information || {}, photos = myPhotos();
  const list = photos.map(p => ({ kind: 'photo', src: p.photo, date: p.date, title: 'Profile photo' }));
  const av = photos[0] ? photoAvatar(mediaUrl(photos[0].photo)).replace('class="avatar', 'data-plist="0" class="avatar') : avatarHtml(S.meId, S.meName);
  let h = `<div class="prof-top">${av}<div><div class="prof-name">${esc(S.meName)}</div><div class="muted">${esc(pi.username || '')}</div></div></div>`;
  const kv = (k, v) => v ? `<div class="kv"><div>${esc(v)}</div><div class="k">${k}</div></div>` : '';
  h += kv('Phone', pi.phone_number) + kv('Username', pi.username) + kv('Bio', pi.bio) + kv('User ID', String(pi.user_id || ''));
  if (photos.length) h += `<div class="list-title" style="padding-left:0">Profile photos (${photos.length})</div><div class="grid">` + photos.map((p, k) => `<div class="cell" data-plist="${k}" style="background-image:url('${mediaUrl(p.photo)}')"></div>`).join('') + '</div>';
  openModal('My profile', h);
  M.plist = list;
}
function showStories() {
  const st = (S.data.stories || []).slice().sort((a, b) => (b.date_unixtime || 0) - (a.date_unixtime || 0));
  const list = st.filter(s => isFile(s.media)).map(s => ({ kind: /\.(mp4|mov|webm)$/i.test(s.media) ? 'video' : 'photo', src: s.media, date: s.date, title: 'Story' }));
  let k = 0;
  const h = st.length ? '<div class="grid">' + st.map(s => {
    if (!isFile(s.media)) return `<div class="cell missing-cell" title="${esc(s.media)}">${esc(fmtListDate(new Date(s.date)))}<br>not included</div>`;
    const isV = /\.(mp4|mov|webm)$/i.test(s.media);
    const thumb = isV ? s.media + '_thumb.jpg' : s.media.replace(/(\.\w+)$/, '_thumb$1');
    return `<div class="cell" data-plist="${k++}" style="background-image:url('${mediaUrl(thumb)}'),url('${mediaUrl(s.media)}')" title="${esc(fmtFull(new Date(s.date)))}">${isV ? '<span class="dur">video</span>' : ''}</div>`;
  }).join('') + '</div>' : '<div class="picker-empty">No stories in this export</div>';
  openModal(`Stories (${st.length})`, h, true);
  M.plist = list;
}
function showContacts() {
  const list = ((S.data.contacts && S.data.contacts.list) || []).slice().sort((a, b) => ((a.first_name || '') + (a.last_name || '')).localeCompare((b.first_name || '') + (b.last_name || '')));
  const row = c => {
    const nm = [c.first_name, c.last_name].filter(Boolean).join(' ') || c.phone_number || '?';
    const chat = S.chats.find(x => x.type === 'personal_chat' && x.name === nm);
    return `<div class="list-row ${chat ? 'click' : ''}" ${chat ? `data-key="${esc(chat.key)}"` : ''} data-s="${esc((nm + ' ' + (c.phone_number || '')).toLowerCase())}">${avatarHtml(c.user_id || nm, nm, 'md')}<div><div class="lr-name">${esc(nm)}</div><div class="lr-sub">${esc(c.phone_number || '')}${c.date ? ' · added ' + esc(fmtListDate(new Date(c.date))) : ''}${chat ? ' · <span style="color:var(--accent)">open chat</span>' : ''}</div></div></div>`;
  };
  openModal(`Contacts (${list.length})`, `<input class="modal-search" id="contact-filter" placeholder="Filter contacts" autocomplete="off">` + (list.length ? list.map(row).join('') : '<div class="picker-empty">No contacts in this export</div>'));
  $('#contact-filter').focus();
}
function showMedia() {
  const c = S.chat; if (!c) return;
  const g = chatGallery(c);
  const files = c.msgs.map((m, i) => [m, i]).filter(([m]) => m.file !== undefined && !m.media_type && m.photo === undefined);
  const voices = c.msgs.map((m, i) => [m, i]).filter(([m]) => m.media_type === 'voice_message' || m.media_type === 'audio_file');
  const links = [];
  c.msgs.forEach((m, i) => entitiesOf(m).forEach(e => { if (e.type === 'link' || e.type === 'text_link') links.push([m, i, e.href || e.text]); }));
  const tabs = [['media', `Media (${g.length})`], ['files', `Files (${files.length})`], ['voice', `Audio (${voices.length})`], ['links', `Links (${links.length})`]];
  const pane = {
    media: g.length ? '<div class="grid">' + g.slice().reverse().map((x, k) => `<div class="cell" data-gal="${g.length - 1 - k}" style="background-image:url('${mediaUrl(x.kind === 'video' ? (x.thumb || x.src) : x.src)}')" title="${esc(fmtFull(pd(x.m)))}">${x.kind === 'video' ? `<span class="dur">${fmtDur(x.m.duration_seconds)}</span>` : ''}</div>`).join('') + '</div>' : '<div class="picker-empty">No media</div>',
    files: files.length ? files.reverse().map(([m, i]) => `<div class="list-row click" data-goto="${i}"><div class="doc-ic" style="width:42px;height:42px">${esc((m.file_name || '?').split('.').pop().slice(0, 4).toUpperCase())}</div><div><div class="lr-name">${esc(m.file_name || 'File')}</div><div class="lr-sub">${fmtSize(m.file_size)} · ${fmtListDate(pd(m))} · ${esc(senderName(m))}${isFile(m.file) ? '' : ' · not included'}</div></div></div>`).join('') : '<div class="picker-empty">No files</div>',
    voice: voices.length ? voices.reverse().map(([m, i]) => `<div class="list-row click" data-goto="${i}">${avatarHtml(m.from_id, senderName(m), 'md')}<div><div class="lr-name">${esc(m.from_id === S.meId ? 'You' : senderName(m))}</div><div class="lr-sub">${m.media_type === 'voice_message' ? 'Voice message' : 'Audio'} · ${fmtDur(m.duration_seconds)} · ${esc(fmtFull(pd(m)))}</div></div></div>`).join('') : '<div class="picker-empty">No audio</div>',
    links: links.length ? links.reverse().map(([m, i, h]) => `<div class="list-row click" data-goto="${i}"><div style="min-width:0"><div class="lr-name" style="word-break:break-all;color:var(--link)">${esc(h)}</div><div class="lr-sub">${esc(fmtFull(pd(m)))} · ${esc(senderName(m))}</div></div></div>`).join('') : '<div class="picker-empty">No links</div>',
  };
  const render = t => `<div class="tabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${k === t ? 'active' : ''}">${l}</button>`).join('')}</div>${pane[t]}`;
  openModal('Shared media – ' + c.name, render('media'), true);
  M.tabs = render;
}
const M = { plist: [], tabs: null };

let toastT;
function toast(msg) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.style.cssText = 'position:fixed;left:50%;bottom:30px;transform:translateX(-50%);background:rgba(0,0,0,.8);color:#fff;padding:9px 16px;border-radius:10px;z-index:99;font-size:13.5px'; document.body.appendChild(t); }
  t.textContent = msg; t.style.display = 'block';
  clearTimeout(toastT); toastT = setTimeout(() => t.style.display = 'none', 2500);
}

function applyTheme(dark) {
  document.body.classList.toggle('dark', dark);
  localStorage.setItem('tv.theme', dark ? 'dark' : 'light');
}

/* ======================================================== events */
function bindUi() {
  $('#picker-list').addEventListener('click', e => { const b = e.target.closest('.picker-item'); if (b) loadExport(S.exports[Number(b.dataset.i)]); });
  $('#root-apply').addEventListener('click', applyRoot);
  $('#root-input').addEventListener('keydown', e => { if (e.key === 'Enter') applyRoot(); });
  $('#picker-cancel').addEventListener('click', () => $('#picker').classList.add('hidden'));

  $('#folders').addEventListener('click', e => { const b = e.target.closest('.folder'); if (b) { S.folder = b.dataset.f; renderFolders(); renderChatList(); } });
  $('#chat-list').addEventListener('click', e => {
    const r = e.target.closest('.result');
    if (r) { openChat(S.byKey.get(r.dataset.key), Number(r.dataset.i), $('#search').value.trim().toLowerCase()); return; }
    const it = e.target.closest('.chat-item');
    if (it) openChat(S.byKey.get(it.dataset.key));
  });
  let st;
  $('#search').addEventListener('input', () => { clearTimeout(st); st = setTimeout(renderChatList, 220); });
  $('#search').addEventListener('keydown', e => { if (e.key === 'Escape') { $('#search').value = ''; renderChatList(); } });
  $('#search-clear').addEventListener('click', () => { $('#search').value = ''; renderChatList(); $('#search').focus(); });

  $('#messages').addEventListener('scroll', onScroll, { passive: true });
  $('#to-bottom').addEventListener('click', () => {
    const N = S.chat.msgs.length;
    if (S.hi >= N) $('#messages').scrollTop = $('#messages').scrollHeight;
    else renderWindow(Math.max(0, N - WINDOW), N, { bottom: true });
  });
  $('#msg-inner').addEventListener('click', e => {
    const t = e.target;
    const sp = t.closest('.spoiler'); if (sp) { sp.classList.toggle('shown'); return; }
    const vp = t.closest('.vplay'); if (vp) { toggleVoice(vp.closest('.voice')); return; }
    const wv = t.closest('.vwave');
    if (wv) {
      const el = wv.closest('.voice');
      if (player.el !== el) toggleVoice(el);
      const r = wv.getBoundingClientRect(), frac = (e.clientX - r.left) / r.width;
      const a = player.audio, setPos = () => { a.currentTime = frac * (a.duration || Number(el.dataset.dur)); };
      if (a.readyState >= 1) setPos(); else a.addEventListener('loadedmetadata', setPos, { once: true });
      return;
    }
    const j = t.closest('[data-jump]'); if (j) { jumpToId(j.dataset.jump); return; }
    const v = t.closest('[data-view]'); if (v) { openViewerForIdx(Number(v.dataset.view)); return; }
  });

  $('#btn-find').addEventListener('click', () => $('#find-bar').classList.contains('hidden') ? openFind() : closeFind());
  $('#find-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); if (S.find.q === $('#find-input').value.trim().toLowerCase() && S.find.hits.length) findStep(e.shiftKey ? 1 : -1); else runFind(); }
    if (e.key === 'Escape') closeFind();
  });
  $('#find-up').addEventListener('click', () => findStep(-1));
  $('#find-down').addEventListener('click', () => findStep(1));
  $('#find-close').addEventListener('click', closeFind);
  $('#btn-date').addEventListener('click', () => {
    const di = $('#date-input');
    if (S.chat && S.chat.msgs.length) {
      const toIso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
      di.min = toIso(pd(S.chat.msgs[0])); di.max = toIso(pd(S.chat.msgs[S.chat.msgs.length - 1]));
      const cur = S.chat.msgs[Math.min(S.hi - 1, Math.max(S.lo, 0))]; if (cur) di.value = toIso(pd(cur));
    }
    try { di.showPicker(); } catch { di.click(); }
  });
  $('#date-input').addEventListener('change', e => jumpToDate(e.target.value));
  $('#btn-media').addEventListener('click', showMedia);

  $('#menu-btn').addEventListener('click', openDrawer);
  $('#drawer-back').addEventListener('click', closeDrawer);
  $('#drawer').addEventListener('click', e => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'theme') { applyTheme(!document.body.classList.contains('dark')); if (S.chat) renderWindow(S.lo, S.hi, { anchor: true }); return; }
    closeDrawer();
    if (a === 'profile') showProfile();
    if (a === 'contacts') showContacts();
    if (a === 'stories') showStories();
    if (a === 'switch') api('/api/exports').then(j => { setExports(j); showPicker(true); }).catch(() => showPicker(true));
  });

  $('#modal-close').addEventListener('click', closeModal);
  $('#modal-back').addEventListener('mousedown', e => { if (e.target.id === 'modal-back') closeModal(); });
  $('#modal-body').addEventListener('click', e => {
    const t = e.target;
    const tab = t.closest('[data-tab]'); if (tab && M.tabs) { $('#modal-body').innerHTML = M.tabs(tab.dataset.tab); return; }
    const pl = t.closest('[data-plist]'); if (pl) { openViewerList(M.plist, Number(pl.dataset.plist)); return; }
    const gl = t.closest('[data-gal]'); if (gl) { V.list = chatGallery(S.chat); V.pos = Number(gl.dataset.gal); V.chat = S.chat; showViewer(); return; }
    const go = t.closest('[data-goto]'); if (go) { closeModal(); S.mark = ''; jumpTo(Number(go.dataset.goto)); return; }
    const ck = t.closest('[data-key]'); if (ck) { closeModal(); openChat(S.byKey.get(ck.dataset.key)); }
  });
  $('#modal-body').addEventListener('input', e => {
    if (e.target.id !== 'contact-filter') return;
    const q = e.target.value.trim().toLowerCase();
    $$('#modal-body .list-row').forEach(r => r.classList.toggle('hidden', !!q && !r.dataset.s.includes(q)));
  });

  $('#v-close').addEventListener('click', closeViewer);
  $('#v-prev').addEventListener('click', () => viewerStep(-1));
  $('#v-next').addEventListener('click', () => viewerStep(1));
  $('#viewer').addEventListener('mousedown', e => { if (e.target.id === 'viewer' || e.target.id === 'v-stage') closeViewer(); });
  $('#v-goto').addEventListener('click', () => {
    const it = V.list[V.pos]; if (!it || !V.chat) return;
    closeViewer(); closeModal();
    if (S.chat !== V.chat) openChat(V.chat, it.i); else { S.mark = ''; jumpTo(it.i); }
  });
  $('#v-reveal').addEventListener('click', () => {
    const it = V.list[V.pos]; if (!it) return;
    fetch('/api/reveal', { method: 'POST', body: S.exp.id + '|' + it.src }).catch(() => { });
  });

  document.addEventListener('keydown', e => {
    if (!$('#viewer').classList.contains('hidden')) {
      if (e.key === 'Escape') closeViewer();
      else if (e.key === 'ArrowLeft') viewerStep(-1);
      else if (e.key === 'ArrowRight') viewerStep(1);
      return;
    }
    if (e.key === 'Escape') {
      if (!$('#modal-back').classList.contains('hidden')) closeModal();
      else if ($('#drawer').classList.contains('open')) closeDrawer();
      else if (!$('#picker').classList.contains('hidden') && S.data) $('#picker').classList.add('hidden');
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && S.chat) { e.preventDefault(); openFind(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#search').focus(); }
  });
}

init();
