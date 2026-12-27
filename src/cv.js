import { contact } from './content.js';
import { phone, education } from './cv-content.js';
import { night } from './night.js';
import { start as startCar } from './sculpture.js';
import { details } from './details.js';

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const make = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = v => v * v * (3 - 2 * v);

// Contact links, on the contact page and at the top of the printed CV
const short = url => url.replace(/^https?:\/\/(www\.)?|\/$/g, '');
const links = [
  ['Email', contact.email, `mailto:${contact.email}`], ['Phone', phone, `tel:${phone.replace(/[^+\d]/g, '')}`],
  ['GitHub', contact.github], ['LinkedIn', contact.linkedin], ['Instagram', contact.instagram],
].filter(l => l[1]).map(([name, text, href = text]) => ({ name, text: short(text), href }));
$('[data-links=big]').append(...links.map((l, i) => make('a', { href: l.href, className: i ? '' : 'button' }, i && l.href.startsWith('http') ? l.name : l.text)));
$('[data-links=plain]').append(...links.map(l => make('a', { href: l.href }, l.text)));

if (education.length) {
  $('#education').hidden = false;
  $('#education').append(...education.map(e => make('div', {}, make('b', {}, e.course), make('p', { className: 'kind' }, [e.place, e.years].filter(Boolean).join(', ')))));
}
if (import.meta.env.DEV) {
  const missing = [!education.length && 'education', !contact.email && 'email', !phone && 'phone'].filter(Boolean);
  if (missing.length) $('#contact footer').before(make('p', { className: 'note' }, `Only you see this. Still to add: ${missing.join(', ')}. Use src/cv-content.js, and src/content.js for email.`));
}

// "I am a ..." types itself out
const words = ['Developer', 'Web Developer', 'Mobile App Developer', 'Problem Solver'], typed = $('#typed');
let w = 0, n = words[0].length, step = -1;
function type() {
  if (calm.matches) { typed.textContent = words[0]; return; }
  if (scrollY < innerHeight) {
    n += step;
    if (n < 0) { w = (w + 1) % words.length; n = 0; step = 1; }
    typed.textContent = words[w].slice(0, n);
  }
  const full = n === words[w].length;
  if (full) step = -1;
  setTimeout(type, full ? 2200 : step > 0 ? 95 : 45);
}
setTimeout(type, 2200);

// The opening line lights up word by word
const lead = $('.lead'), said = lead.textContent.split(' ').map(t => make('span', {}, t));
lead.replaceChildren(...said.flatMap((s, i) => i ? [' ', s] : [s]));

// What a charger and the server say to each other (message names from OCPP 1.6J)
const log = $('.log'), talk = [['>', 'BootNotification'], ['<', 'Accepted'], ['>', 'StatusNotification', 'Available'], ['>', 'Authorize'], ['<', 'Accepted'], ['>', 'StartTransaction', '0 Wh'],
  ['>', 'StatusNotification', 'Charging'], ...[420, 860, 1290, 1730, 2180].map(v => ['>', 'MeterValues', v + ' Wh']), ['>', 'StopTransaction', '2410 Wh'], ['>', 'StatusNotification', 'Available'], ['>', 'Heartbeat']];
let line = 0;
function say() {
  const [way, what, value = ''] = talk[line++ % talk.length];
  log.append(make('div', {}, make('b', {}, way === '>' ? '→ ' : '← '), what.padEnd(20), make('i', {}, value)));
  if (log.children.length > 9) log.firstChild.remove();
}
for (let i = 0; i < 9; i++) say();

// Resume: projects open and close, and a skill lights up the projects that used it
const jobs = $$('.jobs article');
const open = (a, on) => { a.classList.toggle('open', on); $('h4 button', a).setAttribute('aria-expanded', on); };
jobs.forEach((a, i) => { open(a, !i); $('h4 button', a).onclick = () => open(a, !a.classList.contains('open')); });
const skills = $$('.skills button'), hint = $('.hint'), ask = hint.textContent;
skills.forEach(b => b.onclick = () => {
  const on = b.getAttribute('aria-pressed') !== 'true', used = b.closest('div').querySelector('dd').textContent;
  skills.forEach(s => s.setAttribute('aria-pressed', on && s === b));
  $('.jobs').classList.toggle('lit', on);
  jobs.forEach(a => { const hit = on && used.split(', ').includes($('h4', a).textContent); a.classList.toggle('hit', hit); if (on) open(a, hit); });
  hint.textContent = on ? `Used in ${used}.` : ask;
});
$('#save').onclick = () => print();

// Portfolio: scrolling drives past the projects
const drive = $('#portfolio'), stands = $$('.stage li'), last = stands.length - 1;
let near = -1;
const go = i => { const r = drive.getBoundingClientRect(); scrollTo({ top: scrollY + r.top + clamp(i, 0, last) / last * (r.height - innerHeight) }); };
stands.forEach((s, i) => $('.stand', s).onclick = () => i !== near && go(i));
$('#prev').onclick = () => go(near - 1); $('#next').onclick = () => go(near + 1);
function pass(r, H) {
  const at = clamp(-r.top / (r.height - H)) * last, i = Math.floor(at), pos = calm.matches ? Math.round(at) : i + ease(clamp((at - i - .2) / .6)), W = innerWidth;
  stands.forEach((s, k) => {
    const d = k - pos, far = Math.abs(d), el = s.firstElementChild;
    el.style.display = far > 1.6 ? 'none' : '';
    if (far > 1.6) return;
    el.style.transform = `translateX(-50%) translateX(${Math.sign(d) * (Math.min(far, 1) * .5 + Math.max(far - 1, 0) * .3) * W}px) translateZ(${-Math.min(far, 2) * 460}px) rotateY(${-clamp(d, -1, 1) * 42}deg)`;
    el.style.opacity = clamp((1.6 - far) / .5);
    s.style.zIndex = 9 - Math.round(far * 2);
  });
  if (Math.round(pos) !== near) {
    near = Math.round(pos);
    stands.forEach((s, k) => s.classList.toggle('now', k === near));
    $('#prev').disabled = near === 0; $('#next').disabled = near === last;
  }
  return pos;
}

// How the lamps hang in each section: white, blue and amber ring, as [x, y, size, distance, tilt, roll, brightness]
const looks = [
  [null, { hz: .1, up: 1, rings: [[-.24, .9, .87, 9, .02, 0, 1], [.1, 1.2, 2.2, 11, .05, -.06, 1], [.86, .82, .6, 9, .02, -.03, 1]] }],
  ['#about', { hz: .02, up: 1, rings: [[-.5, .74, .78, 8, .1, .03, 1], [.86, .62, .5, 12, .1, -.1, 1], [.3, .66, .3, 22, .02, 0, .8]] }],
  ['#does', { hz: -.2, up: .9, rings: [[.55, .86, .7, 9, .12, -.05, 1], [-.7, .74, .5, 13, .1, .06, 1], [.05, .6, .24, 24, 0, 0, .8]] }],
  ['#resume', { hz: -.34, up: 1, rings: [[.62, .34, .5, 10, .9, -.35, 1], [-.1, .5, 1.15, 12, .12, .05, 1.1], [.86, .02, .2, 24, .5, 0, .8]] }],
  ['.jobs', { hz: -.5, up: .56, rings: [[1.12, .5, .7, 10, .8, -.5, .9], [-1.1, -.1, .8, 11, .9, .5, 1], [-.2, .95, .4, 16, .1, 0, .7]] }],
  ['#portfolio', { hz: -.06, up: 1.1, rings: [[0, .93, 1.5, 11, .06, 0, 1.1], [-.9, .5, .5, 13, .1, .08, 1.1], [.92, .5, .46, 13, .1, -.08, 1.1]] }],
  ['#contact', { hz: -.06, up: 1.1, rings: [[0, .93, 1.5, 11, .06, 0, 0], [-.9, .5, .5, 13, .1, .08, 0], [.92, .5, .46, 13, .1, -.08, 0]] }], // the lamps go out: only the pictures show here
].map(([s, look]) => [s && $(s), look]);
const blend = (a, b, k) => typeof a === 'number' ? a + (b - a) * k : Array.isArray(a) ? a.map((v, i) => blend(v, b[i], k)) : Object.fromEntries(Object.keys(a).map(q => [q, blend(a[q], b[q], k)]));

const canvas = $('#night'), scene = night(canvas), first = $('.first'), bar = $('.bar'), tabs = $$('.bar nav a').map(a => [a, $(a.hash)]), icons = $$('aside nav a'), does = $('#does');
// The menu lights up the section you are in. On a computer a clicked icon lights up at once, not when the page gets there
let going = '';
const mark = hash => { for (const a of [...tabs.map(tab => tab[0]), ...icons]) a.hash === hash ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); };
icons.forEach(a => a.addEventListener('click', () => { if (innerWidth > 760) mark(going = a.hash); }));
addEventListener('wheel', () => { going = ''; }, { passive: true });
// The last page: five night views, each fading into the next. [file, which part a narrow screen shows]
const views = $('#views'), last5 = [['city', 84], ['office', 24], ['peaks', 76], ['desk', 20], ['waves', 50]], end = $('#contact');
let view = 0, age = 0;
function backdrop(H, dt) {
  const near = 1 - end.getBoundingClientRect().top / H; // 0 as the last page comes in, 1 when it fills the screen
  if (near > -1.5 && !views.children.length) views.append(...last5.map(([n, x], i) => { const img = make('img', { alt: '', src: `${import.meta.env.BASE_URL}cv/last/${n}.avif`, className: i ? '' : 'on' }); img.style.objectPosition = `${x}% 50%`; return img; }));
  views.style.visibility = near > 0 ? 'visible' : 'hidden';
  if (near <= 0) return;
  views.style.opacity = ease(clamp(near)); // covers the night scene completely
  const next = (view + 1) % last5.length;
  if (calm.matches || (age += dt) < 6.5 || !views.children[next].naturalWidth) return;
  views.children[view].className = ''; views.children[view = next].className = 'on'; age = 0;
}
const m = { x: 0, y: 0, sx: 0, sy: 0 };
if (!calm.matches) addEventListener('pointermove', e => { m.x = e.clientX / innerWidth * 2 - 1; m.y = e.clientY / innerHeight * 2 - 1; }, { passive: true });

let was = performance.now(), t = 0, seen = -1, slow = 0, quiet = 0, from = scrollY;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, (now - was) / 1000), H = innerHeight, y = scrollY; was = now;
  const moved = y + H * 1e-4 + innerWidth * 1e-7 !== seen; seen = y + H * 1e-4 + innerWidth * 1e-7;
  const p = clamp(y / H / .62);
  if (moved) {
    if (Math.abs(y - from) > 8) { document.body.classList.toggle('reading', y > from && p === 1 && y + H < document.body.scrollHeight - 60); from = y; } // phones: the icons hide on the way down
    first.style.setProperty('--p', ease(p)); first.style.visibility = p === 1 ? 'hidden' : '';
    bar.classList.toggle('on', p > .7);
    const top = lead.getBoundingClientRect().top / H, lit = clamp((1.02 - top) / .58) * (said.length + 3);
    said.forEach((s, i) => s.style.setProperty('--l', clamp((lit - i) / 3, .16)));
    const here = tabs.findLast(([, el]) => el.getBoundingClientRect().top < H * .5);
    const hash = here?.[0].hash ?? '#home';
    if (going === hash) going = '';
    mark(going || hash);
  }
  if (!p) return; // the first page is only the photo
  backdrop(H, dt);
  const r = drive.getBoundingClientRect(), pos = moved || near < 0 ? pass(r, H) : null;
  if (pos !== null) frame.pos = pos;
  if (!calm.matches && (quiet += dt) > .85) { quiet = 0; const d = does.getBoundingClientRect(); if (d.top < H && d.bottom > 0) say(); }
  if (!scene || (calm.matches && !moved && t)) return;
  t += calm.matches ? 1e-6 : dt;
  const k = 1 - Math.exp(-dt * 4);
  m.sx += (m.x - m.sx) * k; m.sy += (m.y - m.sy) * k;
  let look = looks[0][1];
  for (const [el, next] of looks.slice(1)) look = blend(look, next, ease(clamp(1 - el.getBoundingClientRect().top / H / .95)));
  if (r.top < H && r.bottom > 0) look.rings.forEach((ring, i) => ring[0] -= (frame.pos - last / 2) * [.02, .05, .05][i]); // the lamps drift by as you drive
  scene.draw(look, t + 2, m.sx, m.sy);
  if (dt < .1) slow = slow * .96 + dt * .04; // longer gaps mean the tab was in the background
  if (t > 2 && slow > .024) { scene.soften(); slow = 0; } // a slower computer gets a softer picture, not a jerky one
}
requestAnimationFrame(frame);
startCar();
details({ letters: '.top h2,.plate h3', drift: '.top h2', arrive: '.who,#does ul,.skills,.jobs' });
if (import.meta.env.DEV) window.__cv = { scene, looks };
