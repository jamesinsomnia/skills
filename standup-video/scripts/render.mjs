#!/usr/bin/env node
// Makes an update video from a JSON file. See ../SKILL.md and ../references/scenes.md.
//   node render.mjs video.json --check   one picture of every scene (video-check.png), the movement (video-motion.png) and warnings, in seconds
//   node render.mjs video.json           the video (.mp4) and its first picture, next to the JSON
//   node render.mjs video.json --page    the same, and a folder "video-page" with a web page that plays it
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync, mkdirSync, copyFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, resolve, extname, join, basename } from 'node:path'
import { homedir, tmpdir, cpus } from 'node:os'

const file = process.argv[2], CHECK = process.argv.includes('--check'), PAGE = process.argv.includes('--page')
const stop = m => { console.error(m); process.exit(1) }
if (!file || file.startsWith('--')) stop('Usage: node render.mjs video.json [--check | --page]')
const ROOT = dirname(resolve(file)), at = (p, base = ROOT) => resolve(base, p), NAME = basename(file).replace(/\.json$/i, '')
const json = f => { try { return JSON.parse(readFileSync(f, 'utf8')) } catch (e) { stop(e.code === 'ENOENT' ? `File not found: ${f}` : `${f}: ${e.message}`) } }
const spec = json(file)
const TYPES = ['title', 'shot', 'list', 'bars', 'columns', 'numbers', 'count', 'flow', 'recap', 'icons', 'story', 'pages', 'custom']
if (!spec.scenes?.length) stop('The file has no "scenes".')
spec.scenes.forEach((s, i) => { if (!TYPES.includes(s.type)) stop(`Scene ${i + 1}: type "${s.type}" is not one of ${TYPES.join(', ')}`)
  const no = m => stop(`Scene ${i + 1} (${s.type}): ${m}`), num = v => typeof v === 'number' && Number.isFinite(v)
  if (!['numbers', 'recap', 'custom'].includes(s.type) && typeof s.title !== 'string') no('"title" is missing')
  if (['list', 'bars', 'columns', 'numbers', 'flow', 'story', 'pages'].includes(s.type) && !(Array.isArray(s.items) && s.items.length)) no('"items" is missing')
  if (['bars', 'columns'].includes(s.type) && !s.items.every(o => num(o.value) && o.value >= 0)) no('each item needs a "value" that is a number')
  if (s.type === 'numbers' && !s.items.every(o => num(o.value) || typeof o.value === 'string')) no('each item needs a "value"')
  if (s.type === 'count') { if (!Number.isInteger(s.to) || s.to < 0) no('"to" must be a whole number'); if ((s.from ?? 0) > s.to) no('"from" is what it was before and must be smaller than "to". For a part of a whole, use "of"'); if (s.of !== undefined && !(s.of >= s.to)) no('"of" must be "to" or more') }
  if (s.type === 'shot' && !s.image && !s.before && !s.images?.length && !s.film) no('no picture: give "image", "before" and "after", "images", or "film"')
  if (s.type === 'custom' && typeof s.file !== 'string') no('"file" is missing: the .js file of the animation, see references/animation.md')
  if (s.type === 'icons' && !(s.icons && s.before && s.after)) no('it needs "icons" (a folder of .svg files), "before" and "after"')
  if (s.film && !(s.film.file && num(s.film.from ?? 0) && num(s.film.to) && s.film.to > (s.film.from ?? 0))) no('"film" needs "file" and "to" (seconds), and "to" must be later than "from"')
})

const CACHE = join(homedir(), '.cache/update-video')
function playwright() {
  for (const from of [ROOT, process.cwd(), CACHE]) for (const n of ['playwright', 'playwright-core', '@playwright/test']) try { return createRequire(join(from, 'x.js'))(n).chromium } catch {}
  stop(`Playwright is missing. Install it once:\n  npm install --prefix ${CACHE} playwright\n  npx --prefix ${CACHE} playwright install chromium`)
}
try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }) } catch { stop('ffmpeg is missing. Mac: brew install ffmpeg. Windows: winget install ffmpeg. Linux: apt install ffmpeg.') }

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf' }
const embed = (p, base) => { const f = at(p, base); if (!existsSync(f)) stop(`File not found: ${f}`); return `data:${MIME[extname(f).toLowerCase()] ?? stop(`Not a picture or font: ${f}`)};base64,${readFileSync(f).toString('base64')}` }

// drawings that the page draws line by line: only shapes, in the colour of the text around them
const svg = f => { if (!existsSync(f)) stop(`File not found: ${f}`); const t = readFileSync(f, 'utf8').replace(/<\?xml[^>]*>|<!--[\s\S]*?-->|<!DOCTYPE[^>]*>/g, '').trim(); if (!t.startsWith('<svg') || /<(script|foreignObject|image|use|style)|\son\w+=|href=/i.test(t)) stop(`Only a plain SVG drawing can be used here: ${f}`); return t }
const drawings = d => readdirSync(at(d)).filter(n => n.endsWith('.svg')).sort().map(n => ({ name: n.slice(0, -4), svg: svg(join(at(d), n)) }))
// brand: an object, or the path of a JSON file that several videos share (its own paths count from that file)
const brandFile = typeof spec.brand === 'string' ? at(spec.brand) : null, B = { bg: '#0f1115', ink: '#f4f4f1', accent: '#ffc53d', onAccent: '#141413', titleFont: 'Archivo', textFont: 'Archivo', ...(brandFile ? json(brandFile) : spec.brand) }
const BASE = brandFile ? dirname(brandFile) : ROOT, colour = c => /^(#[0-9a-f]{3,8}|[a-z]+|(rgb|hsl|oklch)a?\([\d.,%\s/deg]+\))$/i.test(c) ? c : stop(`Not a colour: ${c}`)
const fontFile = f => /\.(woff2?|ttf|otf)$/i.test(f), google = [...new Set([B.titleFont, B.textFont].filter(f => !fontFile(f)))], notes = [], heavy = {}
let fontCss = '' // each font alone, all weights if it has them: Google refuses the whole request for one weight that is missing
for (const f of google) {
  const ask = async w => { const r = await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(f)}${w}&display=block`, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36' }, signal: AbortSignal.timeout(15000) }).catch(() => null); return r?.ok ? r.text() : '' }
  const tries = [[':wght@400..800', 800], [':wght@300..700', 700], [':wght@400;600;700;800', 800], [':wght@400;700', 700], ['', 400]]
  for (const [w, top] of tries) { const css = await ask(w); if (css) { fontCss += css; heavy[f] = top; break } }
  if (!heavy[f]) notes.push(`Font "${f}" did not come from Google Fonts (wrong name, or no internet): a system font is used`)
}
const face = (name, f) => fontFile(f) ? `@font-face{font-family:${name};src:url(${embed(f, BASE)})}` : ''
const family = (name, f) => fontFile(f) ? name : `"${f.replace(/[^\w -]/g, '')}"`
const scenes = spec.scenes.map(s => ({ ...s, ...Object.fromEntries(['image', 'before', 'after'].filter(k => s[k]).map(k => [k, embed(s[k])])), ...(s.images ? { images: s.images.map(p => embed(p)) } : {}), ...(s.type === 'recap' ? { items: s.items.map(o => o.image ? { ...o, image: embed(o.image) } : o), least: 6.5 } : {}), ...(s.type === 'story' ? { items: s.items.map(o => o.icon ? { ...o, icon: svg(at(o.icon)) } : o) } : {}), ...(s.type === 'icons' ? { icons: drawings(s.icons), old: s.old ? drawings(s.old) : [] } : {}), ...(s.type === 'custom' ? { code: existsSync(at(s.file)) ? readFileSync(at(s.file), 'utf8') : stop(`File not found: ${at(s.file)}`), pictures: Object.fromEntries(Object.entries(s.pictures ?? {}).map(([k, p]) => [k, embed(p)])), drawings: s.drawings ? Object.fromEntries(drawings(s.drawings).map(o => [o.name, o.svg])) : {} } : {}) }))
// a piece of a screen recording, as pictures that the frame shows one after the other
const FILM = 15
scenes.forEach((s, i) => { if (!s.film) return
  const f = at(s.film.file), from = s.film.from ?? 0, speed = s.film.speed ?? 1; if (!existsSync(f)) stop(`File not found: ${f}`)
  const dir = mkdtempSync(join(tmpdir(), 'update-video-film-'))
  try {
    execFileSync('ffmpeg', ['-loglevel', 'error', '-ss', String(from), '-t', String(s.film.to - from), '-i', f, '-vf', `setpts=PTS/${speed},fps=${FILM},scale='min(900,iw)':-2`, '-q:v', '3', join(dir, '%04d.jpg')])
    s.frames = readdirSync(dir).sort().map(n => embed(join(dir, n)))
  } finally { rmSync(dir, { recursive: true, force: true }) }
  if (!s.frames.length) stop(`Scene ${i + 1}: nothing in the film between ${from} and ${s.film.to} seconds`)
  s.least = 0.9 + s.frames.length / FILM + 0.7
})
const W = 1920, H = 1080, FPS = spec.fps ?? 30, RATE = 48000, TEMPO = spec.tempo ?? 1
if (!(TEMPO >= 0.5 && TEMPO <= 2)) stop('"tempo" must be between 0.5 and 2')
// voice: the "say" text of a scene is spoken by a natural voice (names like af_heart, see speak.mjs) or by this Mac; "recording" is a sound file of a person
const pcm = f => { const b = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', f, '-af', 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse', '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }
const VDIR = join(homedir(), '.cache/update-video-voice'), VOICE = { name: existsSync(join(VDIR, 'node_modules/kokoro-js')) || process.platform !== 'darwin' ? 'af_heart' : 'Samantha', ...spec.voice }, natural = /^[a-z][fm]_[a-z]+$/.test(VOICE.name), talks = spec.scenes.some(s => s.say || s.recording), SOUND = talks || spec.sound === true, speech = []
if (talks) {
  const spoken = spec.scenes.some(s => s.say && !s.recording)
  if (spoken && !natural && process.platform !== 'darwin') stop('This voice needs a Mac. Use a natural voice such as "af_heart", or a "recording" in each scene.')
  if (spoken && natural && !existsSync(join(VDIR, 'node_modules/kokoro-js'))) stop(`The natural voices are missing. Install them once (about 500 MB with the model, which comes from Hugging Face at the first use):\n  npm install --prefix ${VDIR} --ignore-scripts kokoro-js@1.2.1`)
  const dir = mkdtempSync(join(tmpdir(), 'update-video-voice-'))
  try {
    if (spoken && natural) { const jobs = join(dir, 'jobs.json'); writeFileSync(jobs, JSON.stringify(spec.scenes.flatMap((s, i) => s.say && !s.recording ? [{ text: s.say, voice: VOICE.name, speed: VOICE.speed ?? 1, out: join(dir, i + '.wav') }] : []))); try { execFileSync(process.execPath, [join(import.meta.dirname, 'speak.mjs'), VDIR, jobs], { stdio: 'pipe' }) } catch (e) { stop('The voice did not work: ' + String(e.stderr).split('\n').filter(l => /Error|error/.test(l))[0]) } }
    spec.scenes.forEach((s, i) => {
    if (!s.say && !s.recording) return
    let f = s.recording && at(s.recording); if (f && !existsSync(f)) stop(`File not found: ${f}`)
    if (!f && natural) f = join(dir, i + '.wav')
    if (!f) { f = join(dir, i + '.aiff'); try { execFileSync('say', ['-v', VOICE.name, '-r', String(VOICE.rate ?? 175), '-o', f, '--', s.say], { stdio: 'pipe' }) } catch { stop(`Voice "${VOICE.name}" does not work. See the names with: say -v '?'`) } }
    const a = speech[i] = pcm(f); let sum = 0; for (const x of a) sum += x * x; const k = 0.11 / (Math.sqrt(sum / a.length) || 1); for (let j = 0; j < a.length; j++) a[j] *= k // all scenes equally loud
    scenes[i].least = Math.max(scenes[i].least ?? 0, (0.5 + a.length / RATE + (spec.pause ?? 0.8)) * TEMPO); if (spec.pause !== undefined) scenes[i].seconds ??= 0
  }) } finally { rmSync(dir, { recursive: true, force: true }) }
}
// sound effects are made here, so they belong to nobody
function mix(info) {
  const out = new Float32Array(Math.ceil((info.total + 1) * RATE)), put = (t, dur, f) => { const a = Math.max(0, Math.round(t * RATE)), n = Math.round(dur * RATE); for (let i = 0; i < n && a + i < out.length; i++) out[a + i] += f(i / RATE, i / n) }
  let seed = 7; const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1, SCALE = [262, 294, 330, 392, 440, 523, 587, 659, 784, 880, 1047, 1175], TAU = 2 * Math.PI
  const pop = (t, f, g) => put(t, 0.5, x => g * Math.min(1, x * 400) * (Math.sin(TAU * f * x) * Math.exp(-x * 14) + 0.28 * Math.sin(TAU * f * 3.9 * x) * Math.exp(-x * 45)))
  const FX = {
    whoosh: (t, v) => { let lo = 0, band = 0; const dur = v || 0.8; put(t, dur, (x, p) => { const f = 2 * Math.sin(Math.PI * (350 + 2600 * Math.sin(Math.PI * p)) / RATE); lo += f * band; band += f * (noise() - lo - 0.7 * band); return 0.085 * band * Math.sin(Math.PI * p) ** 2 }) },
    pop: (t, v) => pop(t, SCALE[Math.min(SCALE.length - 1, Math.max(0, Math.round(v)))], 0.075), tick: (t, v) => put(t, 0.06, x => 0.03 * Math.sin(TAU * (900 + 8 * v) * x) * Math.exp(-x * 80)),
    chime: t => [392, 523, 659, 784].forEach((f, i) => put(t + i * 0.09, 1.8, x => 0.045 * Math.min(1, x * 200) * Math.sin(TAU * f * x) * Math.exp(-x * 3))),
  }
  if (spec.sound !== false) for (const [k, t, v] of info.fx) FX[k](t, v)
  speech.forEach((a, i) => { const s = Math.round((info.starts[i] + 0.5) * RATE); for (let j = 0; j < a.length && s + j < out.length; j++) out[s + j] += a[j] })
  return Buffer.from(out.buffer, 0, Math.round(info.total * RATE) * 4)
}

const html = `<!doctype html><meta charset="utf-8"><style>
${fontCss}
${face('TitleF', B.titleFont)}${face('TextF', B.textFont)}
:root{--tw:${heavy[B.titleFont] ?? 400};--bg:${colour(B.bg)};--ink:${colour(B.ink)};--ac:${colour(B.accent)};--on:${colour(B.onAccent)};--soft:color-mix(in srgb,var(--ink) 74%,var(--bg));--panel:color-mix(in srgb,var(--ink) 15%,var(--bg));--edge:color-mix(in srgb,var(--ink) 24%,var(--bg));--head:${colour(B.title ?? B.accent)};--T:${family('TitleF', B.titleFont)},Arial,sans-serif;--X:${family('TextF', B.textFont)},system-ui,Arial,sans-serif}
*{box-sizing:border-box;margin:0}body{width:${W}px;height:${H}px;background:var(--bg);color:var(--ink);font:600 36px/1.35 var(--X);overflow:hidden;position:relative}
.glow{position:absolute;width:1500px;height:1500px;left:900px;top:-250px;background:radial-gradient(closest-side,color-mix(in srgb,var(--ac) 14%,transparent),transparent)}
.logo{position:absolute;left:110px;top:78px;height:70px;max-width:420px;object-fit:contain;object-position:left;z-index:5}.sc{position:absolute;inset:0;visibility:hidden}
.txt{position:absolute;left:110px;top:150px;bottom:60px;width:760px;display:flex;flex-direction:column;justify-content:center;gap:28px;z-index:4}
h1{font:var(--tw) 68px/1.12 var(--T);color:var(--head)}.w{display:inline-block;overflow:hidden;vertical-align:top;padding:.34em .24em .24em 0;margin:-.3em 0 -.2em}.w>span{display:inline-block}p{color:var(--soft);text-wrap:pretty}
.mid{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:30px;padding:0 120px}.mid h1{font-size:118px}.mid h1 .w{padding-right:.12em;padding-left:.12em}.mid p{font-size:44px}
.cam{position:absolute;inset:0;transform-origin:0 0}.fr{position:absolute;overflow:hidden;background:#000;box-shadow:0 0 0 4px var(--edge),0 40px 90px rgb(0 0 0/.45)}.fr img{position:absolute;left:0;width:100%;display:block}.fr .pic{position:absolute;inset:0;overflow:hidden}
.tag{display:inline-block;padding:12px 28px;border-radius:4px;background:var(--panel);color:var(--ink);white-space:nowrap}.tag.on{background:var(--ac);color:var(--on)}.corner{position:absolute;left:110px;bottom:130px;z-index:6}
.line{position:absolute;top:0;bottom:0;width:5px;background:var(--ac);box-shadow:0 0 24px var(--ac)}.mark{position:absolute;border:5px solid var(--ac);border-radius:12px;box-shadow:0 0 0 2px var(--on)}
.wipe{position:absolute;inset:0;background:var(--ac);z-index:50;transform:translateX(-101%)}.time{position:absolute;left:0;bottom:0;height:8px;width:100%;background:var(--ac);transform-origin:0 50%;z-index:60}
.head{position:absolute;left:110px;right:110px;top:205px}.head p{margin-top:12px;font-size:40px}.list{position:absolute;left:110px;right:110px}.li{display:flex;align-items:center;gap:26px;font-size:42px;padding:20px 0;border-bottom:2px solid var(--panel)}.li svg{flex:none}.li .tag{margin-left:auto;font-size:32px;padding:6px 24px}
.bar{display:grid;grid-template-columns:1fr auto;gap:14px;margin-bottom:40px;font-size:44px}.bar b{font:var(--tw) 52px var(--T);color:var(--head)}.bar i{grid-column:1/-1;height:34px;border-radius:4px;background:var(--panel);overflow:hidden}.bar u{display:block;height:100%;background:var(--ac);transform-origin:0 50%}
.cols{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:28px;height:560px}.col{display:flex;flex-direction:column;justify-content:flex-end;text-align:center;font-size:30px;color:var(--soft)}.col b{font:var(--tw) 46px var(--T);color:var(--head);white-space:nowrap}.col u{display:block;margin:10px 0 14px;border-radius:6px 6px 0 0;background:var(--ac);transform-origin:50% 100%}.col.light u{background:color-mix(in srgb,var(--ac) 45%,var(--bg))}
.chips{display:flex;flex-wrap:wrap;gap:14px}.chip{padding:12px 22px;border:2px solid var(--ac);border-radius:4px;font-size:32px;color:var(--head)}
.nums{display:flex;justify-content:center;gap:150px}.nums h1{font-size:240px;line-height:1;white-space:nowrap}.nums p{color:var(--ink)}
.flow{position:absolute;left:960px;right:110px;top:150px;bottom:90px;display:flex;flex-direction:column;justify-content:center;gap:0}.box{padding:26px 36px;border:3px solid var(--edge);border-radius:12px;background:var(--panel);font-size:42px}.box.on{background:var(--ac);border-color:var(--ac);color:var(--on)}.arr{height:58px;display:grid;place-items:center;color:var(--ac)}
.recap{position:absolute;inset:36px 36px 44px;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));grid-template-rows:repeat(4,minmax(0,1fr));grid-auto-flow:dense;gap:18px}.tile{position:relative;overflow:hidden;border-radius:28px;background:var(--panel);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:10px;padding:22px;font-size:29px;line-height:1.18}
.tile.accent{background:var(--ac);color:var(--on)}.tile.light{background:var(--ink);color:var(--bg)}.tile b{font:var(--tw) 84px/1 var(--T);color:var(--head);white-space:nowrap}.tile.accent b,.tile.light b{color:inherit}.tile img{display:block;max-width:none}.tile .shotpic{flex:1;min-height:0;width:100%;border-radius:18px;overflow:hidden;background-size:cover;background-repeat:no-repeat}.tile.pic{justify-content:flex-start;gap:16px}.tile.pic.phone{padding:22px 26px 0}.tile.phone .shotpic{border-radius:26px 26px 0 0;box-shadow:0 0 0 4px var(--edge)}.tile .mini{font-size:21px;line-height:1;padding:7px 12px;border-radius:99px;background:color-mix(in srgb,currentColor 16%,transparent)}.tile span{text-wrap:balance}.tile .cap{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px 14px}.tile .hero{max-width:74%;max-height:46%;object-fit:contain}

.ring{position:absolute;left:50%;top:50%;width:900px;height:900px;margin:-450px;border-radius:50%;border:5px solid var(--ac)}.dot{position:absolute;left:50%;top:50%;border-radius:50%;background:var(--ac)}
.ic{position:absolute;color:var(--ac)}.ic svg{display:block;width:100%;height:100%;overflow:visible}.big{position:absolute;left:0;right:0;text-align:center;font:var(--tw) 72px/1.1 var(--T);color:var(--head)}
.story{position:absolute;left:110px;right:110px;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:74px;perspective:1800px}.card{position:relative;padding:34px 38px 38px;border-radius:24px;border:3px solid var(--edge);background:var(--panel);display:flex;flex-direction:column;gap:20px;font-size:37px;line-height:1.3}.card.on{background:var(--ac);border-color:var(--ac);color:var(--on)}.card small{font-size:30px;color:var(--head)}.card.on small{color:inherit}.card .vis{height:132px;display:flex;align-items:center;color:var(--head);font:var(--tw) 92px/1 var(--T);position:relative;white-space:nowrap}.card.on .vis{color:inherit}.card .vis svg{width:116px;height:116px;overflow:visible}.card .vis>span{position:absolute;left:0}.card .cut{position:absolute;left:-8px;right:-8px;top:46%;height:10px;border-radius:5px;background:currentColor}.card .next{position:absolute;right:-61px;top:50%;width:46px;color:var(--ac)}.foot{position:absolute;left:110px;right:110px;display:flex;align-items:center;gap:30px;font-size:33px;color:var(--soft)}.foot .tag{flex:none;font-size:32px}
.sheet{position:absolute;border-radius:10px;background:#fff;box-shadow:0 18px 50px rgb(0 0 0/.22);padding:34px 28px}.sheet i{display:block;height:12px;border-radius:6px;background:#cfd4d6;margin-bottom:20px}.sheet.gone{background:none;box-shadow:none;border:6px dashed var(--ac);display:grid;place-items:center;font:var(--tw) 150px/1 var(--T);color:var(--ac)}.under{position:absolute;text-align:center;font-size:36px;color:var(--ink)}.beam{position:absolute;width:10px;border-radius:5px;background:var(--ac);box-shadow:0 0 60px 26px color-mix(in srgb,var(--ac) 40%,transparent)}
</style><body><div class="glow"></div>${B.logo ? `<img class="logo" src="${embed(B.logo, BASE)}">` : ''}<div id="root"></div><div class="wipe"></div><div class="time"></div>
<script>{
const TEMPO=${TEMPO};
const LOGO=${JSON.stringify(B.logo ? embed(B.logo, BASE) : '')};
const S=${JSON.stringify(scenes).replace(/</g, '\\u003c')},root=document.getElementById('root'),anims=[],ticks=[],warn=[],marks=[],fx=[],starts=[],F=(k,t,v=0)=>void fx.push([k,t,v])
const OUT='cubic-bezier(.16,1,.3,1)',IO='cubic-bezier(.65,0,.35,1)'
const A=(el,k,at,dur,easing=OUT,fill='both')=>{const a=el.animate(k,{delay:at*1000,duration:dur*1000,easing,fill});a.pause();anims.push(a)}
const E=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const el=(h,p)=>{const t=document.createElement('template');t.innerHTML=h.trim();const e=t.content.firstChild;p.append(e);return e}
const words=s=>E(s).split('\\n').map(l=>l.split(' ').map(w=>'<span class="w"><span>'+w+'</span></span>').join('')).join('<br>')
const rise=(h,at,step=.07)=>h.querySelectorAll('.w>span').forEach((w,i)=>A(w,[{transform:'translateY(170%)'},{transform:'none'}],at+i*step,.7))
const fade=(e,at,y=24)=>A(e,[{opacity:0,transform:'translateY('+y+'px)'},{opacity:1,transform:'none'}],at,.6)
const slide=(e,at)=>A(e,[{opacity:0,transform:'translateX(-60px)'},{opacity:1,transform:'none'}],at,.6)
const up=(at,v,dur,f)=>ticks.push(t=>{const k=Math.min(1,Math.max(0,(t-at)/dur));f(v*(1-Math.pow(1-k,4)))})
const say=(v,to)=>{const d=(String(to).split('.')[1]||'').length;return v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})}
// smaller until it fits
const fit=(e,ok,min,name)=>{let z=parseFloat(getComputedStyle(e).fontSize);while(!ok()&&z>min)e.style.fontSize=(z-=2)+'px';if(!ok())warn.push(name)}
const text=(s,at,d,n)=>{const t=el('<div class="txt"><h1>'+words(d.title)+'</h1>'+(d.text?'<p>'+E(d.text)+'</p>':'')+'</div>',s),h=t.querySelector('h1');rise(h,at+.12);if(d.text)fade(t.querySelector('p'),at+.45)
  if(d.chips){const c=el('<div class="chips"></div>',t);d.chips.forEach((x,i)=>{const e=el('<div class="chip">'+E(x)+'</div>',c);A(e,[{opacity:0,transform:'scale(.8)'},{opacity:1,transform:'none'}],at+.9+i*.16,.5)})}
  if(d.tag){fade(el('<div class="tag'+(d.tagOn?' on':'')+'" style="align-self:flex-start">'+E(d.tag)+'</div>',t),at+.9);F('pop',at+.95,7)}
  fit(h,()=>[...h.querySelectorAll('.w')].every(w=>w.offsetWidth<=770)&&h.offsetHeight<=260,40,n+': the title is too long');if(t.scrollHeight>t.clientHeight+2||t.scrollWidth>765)warn.push(n+': too much text on the left');return t}
const head=(s,at,d,n)=>{const m=el('<div class="head"><h1>'+words(d.title.replace(/\\s*\\n\\s*/g,' '))+'</h1>'+(d.text?'<p>'+E(d.text)+'</p>':'')+'</div>',s),h=m.querySelector('h1');rise(h,at+.2,.05);if(d.text)fade(m.querySelector('p'),at+.5);fit(h,()=>h.offsetHeight<=100,40,n+': the title is too long for one line');return m}
const tick='<svg width="44" height="44" viewBox="0 0 44 44"><rect width="44" height="44" rx="4" fill="var(--ac)"/><path d="M11 23l8 8 15-17" fill="none" stroke="var(--on)" stroke-width="5" pathLength="1" stroke-dasharray="1"/></svg>'

const read=d=>{const w=[d.title,d.text,d.tag,d.note,...(d.chips??[]),...(d.items??[]).flatMap(o=>typeof o==='string'?[o]:[o.text,o.tag,o.label])].filter(Boolean).join(' ').split(/\\s+/).length;return 1.8+w/3.2}
const KIND={
title:{sec:3,out:'wipe',go(s,at,d,n,len){const m=el('<div class="mid"><h1>'+words(d.title)+'</h1>'+(d.text?'<p>'+E(d.text)+'</p>':'')+'</div>',s),h=m.querySelector('h1');rise(h,at+.15,.12);F('chime',at+.25);for(let i=0;i<3;i++)A(el('<div class="ring"></div>',s),[{opacity:.7,transform:'scale(.1)'},{opacity:0,transform:'scale('+(1.6+i*.5)+')'}],at+.05+i*.22,1.7);for(let i=0;i<34;i++){const g=i*2.399,z=8+i%4*5,R=520+i%7*110;A(el('<div class="dot" style="width:'+z+'px;height:'+z+'px"></div>',s),[{opacity:1,transform:'translate(0,0) scale(1)'},{opacity:0,transform:'translate('+Math.cos(g)*R*1.5+'px,'+Math.sin(g)*R*.8+'px) scale(.3)'}],at+.1+i%5*.05,1.9)}s.append(m);if(d.text)fade(m.querySelector('p'),at+.8);A(m,[{transform:'scale(1)'},{transform:'scale(1.045)'}],at,len,'linear');fit(h,()=>h.offsetHeight<=290&&h.scrollWidth<=1680,56,n+': the title is too long')}},
shot:{sec:d=>4.2+(d.after?.8:0)+(d.focus?.6:0)+(d.mark?.5:0)+Math.max(0,(d.images?.length??1)-1)*1.5,out:'push',go(s,at,d,n,len){text(s,at,d,n)
  const srcs=d.frames??d.images??[d.before??d.image,...(d.after?[d.after]:[])];if(!srcs[0]){warn.push(n+': no picture');return}
  const cam=el('<div class="cam"></div>',s),phone=(d.frame??'phone')==='phone',probe=document.querySelector('img[data-p="'+n+'"]'),r=probe.naturalHeight/probe.naturalWidth,long=r>1.6,w=phone?430:long?900:Math.min(900,Math.round(800/r)),h=phone?930:Math.min(800,Math.round(w*r)),x=phone?1175:910+(900-w)/2,y=(1080-h)/2
  const f=el('<div class="fr" style="left:'+x+'px;top:'+y+'px;width:'+w+'px;height:'+h+'px;border-radius:'+(phone?44:16)+'px"></div>',cam),pic=src=>el('<div class="pic"><img src="'+src+'" style="top:'+(-(d.top??0)*100)+'%"></div>',f)
  F('whoosh',at,.7);A(f,[{transform:'translateY(1000px) rotate('+(phone?5:2)+'deg)'},{transform:'none'}],at+.05,.95);const pics=srcs.map(pic)
  if(d.after){const l=el('<div class="line"></div>',f),a=at+1.6+(d.hold??0);F('whoosh',a,1.1);F('pop',a+1,9);A(pics[1],[{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0% 0 0)'}],a,1.1,IO);A(l,[{transform:'translateX(-9px)'},{transform:'translateX('+(w+6)+'px)'}],a,1.1,IO)
    const t=(x,on,b,e)=>{const g=el('<div class="tag corner'+(on?' on':'')+'">'+E(x)+'</div>',s);A(g,[{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],b,.45);if(e)A(g,[{opacity:1},{opacity:0}],e,.25,'linear','forwards')};t(d.beforeLabel??'Before',0,at+.9,a+.3);t(d.afterLabel??'Now',1,a+.7);if(a+1.6>at+len)warn.push(n+': "hold" is too long for this scene')}
  else if(d.frames)ticks.push(t=>{const k=Math.min(pics.length-1,Math.max(0,Math.floor((t-at-.9)*${FILM})));pics.forEach((p,i)=>p.style.visibility=i===k?'inherit':'hidden')})
  else pics.slice(1).forEach((p,i)=>F('pop',at+2.2+i*1.5,6+i)||A(p,[{opacity:0},{opacity:1}],at+2.2+i*1.5,.35,'linear'))
  let end=at+(d.after&&!d.hold?2.8:1.2);if(d.focus){const z=d.zoom??1.45,X=x+d.focus[0]*w,Y=y+d.focus[1]*h;A(cam,[{transform:'none'},{transform:'translate('+(1390-X*z)+'px,'+(540-Y*z)+'px) scale('+z+')'}],end,1.1,IO);end+=1}
  else if(!d.mark)A(cam,[{transform:'none'},{transform:'translate(-55px,-22px) scale(1.04)'}],at+1,Math.max(1,len-1),'linear')
  if(d.mark){const m=el('<div class="mark" style="left:'+d.mark[0]*100+'%;top:'+d.mark[1]*100+'%;width:'+d.mark[2]*100+'%;height:'+d.mark[3]*100+'%"></div>',f);A(m,[{opacity:0,transform:'scale(1.12)'},{opacity:1,transform:'none'}],end,.45)}}},
list:{sec:d=>2.6+d.items.length*.65,out:'wipe',go(s,at,d,n){const m=head(s,at,d,n),l=el('<div class="list" style="top:'+(m.offsetTop+m.offsetHeight+24)+'px"></div>',s);if(d.items.length>6)warn.push(n+': more than 6 rows');d.items.forEach((x,i)=>{const o=typeof x==='string'?{text:x}:x,e=el('<div class="li">'+(o.tag?'':tick)+'<span>'+E(o.text)+'</span>'+(o.tag?'<span class="tag'+(o.on?' on':'')+'">'+E(o.tag)+'</span>':'')+'</div>',l),a=at+.55+i*.42;F('pop',a+.1,i+3);slide(e,a);const p=e.querySelector('path');if(p)A(p,[{strokeDashoffset:1},{strokeDashoffset:0}],a+.25,.35,IO);if(e.offsetHeight>112)warn.push(n+': row '+(i+1)+' is longer than one line')});if(l.offsetTop+l.offsetHeight>1050)warn.push(n+': the list runs out of the screen')}},
bars:{sec:6.4,out:'push',go(s,at,d,n){const m=head(s,at,d,n),l=el('<div class="list" style="top:'+(m.offsetTop+m.offsetHeight+48)+'px"></div>',s),u=d.unit??'%',top=(d.max??Math.max(...(u==='%'?[100]:[]),...d.items.map(o=>o.value)))||1;if(d.items.some(o=>o.value>top))warn.push(n+': a value is bigger than "max"');d.items.forEach((o,i)=>{const e=el('<div class="bar"><span>'+E(o.label)+'</span><b></b><i><u style="width:'+Math.min(100,o.value/top*100)+'%"></u></i></div>',l),a=at+.8+i*.35;F('pop',a+.9,4+i*2);fade(e,a-.2);A(e.querySelector('u'),[{transform:'scaleX(0)'},{transform:'none'}],a,1.5);up(a,o.value,1.5,v=>e.querySelector('b').textContent=say(v,o.value)+u)});if(d.note)fade(el('<p style="font-size:38px">'+E(d.note)+'</p>',l),at+3);if(l.offsetTop+l.offsetHeight>1050)warn.push(n+': the bars run out of the screen')}},
columns:{sec:d=>4.6+d.items.length*.28,out:'push',go(s,at,d,n){const m=head(s,at,d,n),l=el('<div class="list" style="top:'+(m.offsetTop+m.offsetHeight+36)+'px"><div class="cols"></div></div>',s),g=l.firstChild,u=d.unit??'%',top=(d.max??Math.max(...d.items.map(o=>o.value)))||1;if(d.items.length>12)warn.push(n+': more than 12 columns');if(d.items.some(o=>o.value>top))warn.push(n+': a value is bigger than "max"')
  d.items.forEach((o,i)=>{const c=el('<div class="col'+(o.light?' light':'')+'"><b></b><u style="height:'+o.value/top*430+'px"></u><span>'+E(o.label)+'</span></div>',g),a=at+.7+i*.22,v=c.querySelector('b'),low=Math.min(...d.items.map(o=>o.value)),high=Math.max(...d.items.map(o=>o.value));F('pop',a+.3,(o.value-low)/((high-low)||1)*10);v.textContent=say(o.value,o.value)+u;if(c.scrollWidth>c.clientWidth+1)warn.push(n+': column '+(i+1)+' is too narrow for its text');A(c.querySelector('u'),[{transform:'scaleY(0)'},{transform:'none'}],a,.9);fade(v,a+.35,14);fade(c.querySelector('span'),a-.1,0)})
  if(d.note)fade(el('<p style="font-size:34px;margin-top:22px">'+E(d.note)+'</p>',l),at+2.6);if(l.offsetTop+l.offsetHeight>1052)warn.push(n+': the chart runs out of the screen')}},
numbers:{sec:4.6,out:'push',go(s,at,d,n){const m=el('<div class="mid" style="gap:44px"><div class="nums"></div>'+(d.text?'<p>'+E(d.text)+'</p>':'')+'</div>',s),g=m.firstChild;d.items.forEach((o,i)=>{const c=el('<div><h1></h1><p>'+E(o.label)+'</p></div>',g),h=c.firstChild,num=typeof o.value==='number',put=v=>h.textContent=(o.before??'')+(num?say(v,o.value):o.value)+(o.unit??'');put(o.value);A(h,[{opacity:0,transform:'scale(.7)'},{opacity:1,transform:'none'}],at+i*.3,.7);F('pop',at+.15+i*.3,5+i*2);if(num)up(at+.1+i*.3,o.value,1.3,put);fade(c.lastChild,at+.6+i*.3)});if(d.text)fade(m.lastChild,at+1.6);fit(g.firstChild.firstChild,()=>g.scrollWidth<=1680,90,n+': the numbers are too wide');g.querySelectorAll('h1').forEach(h=>h.style.fontSize=g.firstChild.firstChild.style.fontSize)}},
count:{sec:5.2,out:'push',go(s,at,d,n){text(s,at,d,n);const all=d.of??d.to,N=Math.min(60,all),z=N>40?70:84,c=N>40?10:8,from=d.from??0,box=el('<div style="position:absolute;left:1000px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;gap:44px"></div>',s),b=el('<div style="font:var(--tw) 150px/1 var(--T);color:var(--head);white-space:nowrap"></div>',box),g=el('<div style="display:grid;grid-template-columns:repeat('+c+','+z+'px);gap:16px"></div>',box),when=i=>i<from?at+.6+i*.09:at+(from?2:.9)+(i-from)*(2/Math.max(1,d.to-from))
  if(all>60)warn.push(n+': more than 60 squares, use "numbers"');for(let i=0;i<N;i++){const e=el('<div style="height:'+z+'px;border-radius:10px;background:var(--panel);position:relative"></div>',g);if(!d.of)e.style.background='none';else fade(e,at+.3,0);if(i<d.to)A(el('<div style="position:absolute;inset:0;border-radius:10px;background:'+(i<from?'var(--soft)':'var(--ac)')+'"></div>',e),[{opacity:0,transform:'scale(.4)'},{opacity:1,transform:'none'}],when(i),.4);if(i<d.to)F('tick',when(i)+.1,i)}
  ticks.push(t=>{let k=0;while(k<Math.min(N,d.to)&&t>=when(k)+.12)k++;b.innerHTML=k+(d.of?'<span style="font-size:72px;color:var(--soft)"> / '+all+'</span>':'')})}},
recap:{sec:6.5,out:'push',go(s,at,d,n,len){const g=el('<div class="recap"></div>',s);let cells=0
  d.items.forEach((o,i)=>{const [c,r]=(o.size??'1x1').split('x').map(Number),pic=!!o.image,tall=o.phone===true;cells+=c*r
    const e=el('<div class="tile '+(o.look??'')+(pic?' pic':'')+(tall?' phone':'')+'" style="grid-column:'+(o.at?o.at[0]+' / ':'')+'span '+c+';grid-row:'+(o.at?o.at[1]+' / ':'')+'span '+r+'"></div>',g)
    if(o.logo&&LOGO)el('<img class="hero" src="'+LOGO+'">',e)
    let b;if(o.big!==undefined){b=el('<b>'+E(o.big)+E(o.unit??'')+'</b>',e);if(o.look==='accent'&&c>1&&r>1)b.style.fontSize='104px'}
    if(o.text||o.tag)el('<div class="cap">'+(o.text?'<span>'+E(o.text).replace(/\\n/g,'<br>')+'</span>':'')+(o.tag?'<span class="mini">'+E(o.tag)+'</span>':'')+'</div>',e)
    if(pic)el('<div class="shotpic" style="background-image:url('+o.image+');background-position:'+(o.focus??[.5,0]).map(v=>v*100+'%').join(' ')+'"></div>',e)
    if(b)fit(b,()=>b.scrollWidth<=e.clientWidth-40,34,n+': "'+o.big+'" is too wide for its tile')
    if(typeof o.big==='number')up(at+.25+i*.11,o.big,1.1,v=>b.textContent=say(v,o.big)+(o.unit??''))
    if(e.scrollHeight>e.clientHeight+2||e.scrollWidth>e.clientWidth+2)warn.push(n+': tile '+(i+1)+' has too much in it')
    A(e,[{opacity:0,transform:'translateY(60px) scale(.86)'},{opacity:1,transform:'none'}],at+.1+i*.11,.75);F('pop',at+.15+i*.11,2+i)})
  if(cells!==24)warn.push(n+': the tiles fill '+cells+' of 24 places (6 wide, 4 high)');if([...g.children].some(e=>e.offsetTop+e.offsetHeight>g.clientHeight+2))warn.push(n+': the tiles do not fit in 4 rows, change the sizes or "at"')
  A(g,[{transform:'scale(1.035)'},{transform:'none'}],at,Math.min(len,3.2));const l=document.querySelector('body>.logo');if(l)ticks.push(t=>{l.style.opacity=t>=at&&t<at+len?0:1})}},
flow:{sec:d=>2.8+d.items.length*.7,out:'push',go(s,at,d,n){text(s,at,d,n);const f=el('<div class="flow"></div>',s);d.items.forEach((x,i)=>{const o=typeof x==='string'?{text:x}:x,a=at+.6+i*.6;F('pop',a+.1,o.on?9:4+i);if(i)A(el('<div class="arr"><svg width="34" height="44" viewBox="0 0 34 44" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M17 4v34M5 27l12 12 12-12"/></svg></div>',f),[{opacity:0},{opacity:1}],a-.2,.3,'linear');fade(el('<div class="box'+(o.on?' on':'')+'">'+E(o.text)+'</div>',f),a)});if(f.scrollHeight>f.clientHeight+2)warn.push(n+': too many boxes')}}
}
const lines=(e,at,dur=.7)=>e.querySelectorAll('path,circle,rect,line,polyline,polygon,ellipse').forEach((q,i)=>{q.setAttribute('pathLength',1);q.setAttribute('stroke-dasharray',1);A(q,[{strokeDashoffset:1,opacity:0},{opacity:1,offset:.1},{strokeDashoffset:0,opacity:1}],at+i*.05,dur,IO)})
KIND.icons={sec:10,out:'push',go(s,at,d,n,len){const two=at+Math.max(2.3,len*.24),three=at+Math.max(4.7,len*.45),label=(t,a,b)=>{const g=el('<div class="big" style="top:900px"><h1 style="font-size:76px">'+words(t)+'</h1></div>',s);rise(g,a,.05);A(g,[{opacity:1},{opacity:0,transform:'translateY(-30px)'}],b,.3,'linear','forwards')}
  const grid=(list,cols,size,step,down)=>{const rows=Math.ceil(list.length/cols);return list.map((o,i)=>{const r=Math.floor(i/cols),k=r===rows-1?list.length-r*cols:cols;return{x:960+(i%cols-(k-1)/2)*step-size/2,y:525+(r-(rows-1)/2)*down-size/2,e:o}})}
  if(d.labels){label(d.labels[0],at+.2,two-.25);label(d.labels[1],two+.35,three-.25)}
  grid(d.old,12,88,146,126).forEach((c,i)=>{const e=el('<div class="ic" style="left:'+c.x+'px;top:'+c.y+'px;width:88px;height:88px">'+c.e.svg+'</div>',s),t=(i*37%17-8)*2.2,a=at+.1+(i*7%d.old.length)*.022;A(e,[{opacity:0,transform:'translateY(-120px) rotate('+t*3+'deg) scale(.4)'},{opacity:1,transform:'rotate('+t+'deg)'}],a,.7);if(i%4===0)F('tick',a+.2,i*3);A(e,[{opacity:1,transform:'rotate('+t+'deg)'},{opacity:0,transform:'translate('+(916-c.x)+'px,'+(456-c.y)+'px) rotate('+(t+200)+'deg) scale(.1)'}],two-.35+i%9*.02,.5,'cubic-bezier(.6,0,.9,.4)','forwards')})
  F('whoosh',two-.35,.7);F('chime',two+.25);A(el('<div class="ring"></div>',s),[{opacity:.9,transform:'scale(.05)'},{opacity:0,transform:'scale(2.2)'}],two+.1,1.2)
  const w=430,h=930,x=1175,y=75,cam=el('<div class="cam"></div>',s),f=el('<div class="fr" style="left:'+x+'px;top:'+y+'px;width:'+w+'px;height:'+h+'px;border-radius:44px"></div>',cam),pic=q=>el('<div class="pic"><img src="'+q+'"></div>',f);F('whoosh',three-.2,.8);A(f,[{transform:'translateY(1050px) rotate(6deg)'},{transform:'none'}],three-.2,.9);pic(d.before)
  const used={},cells=grid(d.icons,8,104,176,168),land=d.land??[]
  cells.forEach((c,i)=>{const e=el('<div class="ic" style="left:'+c.x+'px;top:'+c.y+'px;width:104px;height:104px">'+c.e.svg+'</div>',s),a=two+.15+i*.035;A(e,[{opacity:0,transform:'scale(.2)'},{opacity:1,transform:'none'}],a,.55);lines(e,a+.05);if(i%3===0)F('pop',a+.1,i/3);const L=land.filter(l=>l.icon===c.e.name);if(!L.length)A(e,[{opacity:1,transform:'none'},{opacity:0,transform:'scale(.4)'}],three-.25+i*.008,.35,'linear','forwards');else A(e,[{opacity:1},{opacity:0}],three+.3+land.indexOf(L[0])*.28,.05,'linear','forwards')})
  land.forEach((l,i)=>{const c=cells.find(c=>c.e.name===l.icon);if(!c){warn.push(n+': no icon "'+l.icon+'"');return}
    const a=three+.3+i*.28,z=l.size*w,X=x+l.at[0]*w,Y=y+l.at[1]*h,e=el('<div class="ic" style="left:'+(X-z/2)+'px;top:'+(Y-z/2)+'px;width:'+z+'px;height:'+z+'px;z-index:8;color:'+(l.white?'#fff':'var(--ac)')+'">'+c.e.svg+'</div>',s),from='translate('+(c.x+52-X)+'px,'+(c.y+52-Y)+'px) scale('+104/z+')'
    A(e,[{opacity:1,transform:from},{opacity:1,transform:'none'}],a,.75,IO,'both');ticks.push(t=>e.style.visibility=t>=a&&t<a+1.05?'inherit':'hidden')
    const q=pic(d.after),at2=(l.at[0]*100)+'% '+(l.at[1]*100)+'%';A(q,[{clipPath:'circle(0px at '+at2+')'},{clipPath:'circle('+z*1.05+'px at '+at2+')'}],a+.68,.3);A(el('<div class="ring" style="left:'+l.at[0]*100+'%;top:'+l.at[1]*100+'%;width:120px;height:120px;margin:-60px"></div>',f),[{opacity:1,transform:'scale(.2)'},{opacity:0,transform:'scale(1.3)'}],a+.7,.6);F('pop',a+.72,4+i)})
  const done=three+1.05+land.length*.28;A(pic(d.after),[{opacity:0},{opacity:1}],done,.4,'linear');let last='none';(d.zooms??[]).forEach((v,i)=>{const z=v[2]??2,b=done+.35+i*1.75,to='translate('+(1390-(x+v[0]*w)*z)+'px,'+(540-(y+v[1]*h)*z)+'px) scale('+z+')';if(b+1.1>at+len)warn.push(n+': no time for zoom '+(i+1));F('whoosh',b,.7);A(cam,[{transform:last},{transform:to}],b,.95,IO,i?'forwards':'both');last=to});text(s,three+1.3,d,n);if(done+.9>at+len)warn.push(n+': too short for its animation, give it "seconds": '+Math.ceil(done+1.2-at))}}
KIND.story={sec:d=>3+d.items.length*1.9,out:'push',go(s,at,d,n,len){const m=head(s,at,{...d,text:null},n),top=m.offsetTop+m.offsetHeight+44,g=el('<div class="story" style="top:'+top+'px"></div>',s),step=Math.min(2.6,Math.max(.7,(len-2.2)/d.items.length))
  d.items.forEach((o,i)=>{const a=at+.45+i*step,c=el('<div class="card'+(o.on?' on':'')+'"><small>'+E(o.label)+'</small>'+(o.icon||o.big!==undefined?'<div class="vis">'+(o.icon??'')+'</div>':'')+'<div>'+E(o.text)+'</div></div>',g),v=c.querySelector('.vis');A(c,[{opacity:0,transform:'translateY(90px) rotateX(-38deg) scale(.9)'},{opacity:1,transform:'none'}],a,.8);F('pop',a+.1,o.on?10:4+i*2)
    if(o.icon)lines(v,a+.3,.9)
    if(o.big!==undefined){const b=el('<span>'+E(o.big)+'</span>',v);if(o.was!==undefined){const w=el('<span>'+E(o.was)+'<i class="cut"></i></span>',v);A(w.lastChild,[{transform:'scaleX(0)',transformOrigin:'0 50%'},{transform:'none',transformOrigin:'0 50%'}],a+.75,.3,IO);A(w,[{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-90px)'}],a+1.15,.35,IO);A(b,[{opacity:0,transform:'translateY(90px)'},{opacity:1,transform:'none'}],a+1.25,.45);F('tick',a+1.25,20)}else A(b,[{opacity:0,transform:'scale(.5)'},{opacity:1,transform:'none'}],a+.3,.6);if(b.offsetWidth>v.clientWidth)warn.push(n+': "'+o.big+'" is too wide')}
    if(i<d.items.length-1)A(el('<div class="next"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16M13 5l7 7-7 7"/></svg></div>',c),[{opacity:0,transform:'translate(-30px,-50%)'},{opacity:1,transform:'translate(0,-50%)'}],a+step-.2,.35)})
  const y=top+g.offsetHeight+34;if(d.note||d.tag){const f=el('<div class="foot" style="top:'+y+'px">'+(d.tag?'<div class="tag'+(d.tagOn?' on':'')+'">'+E(d.tag)+'</div>':'')+(d.note?'<span>'+E(d.note)+'</span>':'')+'</div>',s);fade(f,at+.6+step*(d.items.length-1)+.5);if(y+f.offsetHeight>1050)warn.push(n+': too much text')}else if(y>1080)warn.push(n+': too much text')}}
KIND.pages={sec:6,out:'push',go(s,at,d,n,len){text(s,at,d,n);const N=d.items.length,w=Math.min(250,(850-(N-1)*36)/N),h=w*1.36,x0=1385-(N*w+(N-1)*36)/2,y=(1080-h)/2-40,scan=at+1.5,dur=Math.max(1.3,Math.min(2.6,len*.3)),hit=i=>scan+dur*((i+.5)/N)
  d.items.forEach((x,i)=>{const o=typeof x==='string'?{text:x}:x,X=x0+i*(w+36),box='left:'+X+'px;top:'+y+'px;width:'+w+'px;height:'+h+'px',a=at+.35+i*.18
    const e=o.missing?el('<div class="sheet gone" style="'+box+'"><span>?</span></div>',s):el('<div class="sheet" style="'+box+'">'+[55,90,80,95,70,88,60].map(k=>'<i style="width:'+k+'%"></i>').join('')+'</div>',s);F('whoosh',a,.4)
    if(o.missing){A(e,[{opacity:0},{opacity:.35}],a,.5);A(e,[{opacity:.35,transform:'none'},{opacity:1,transform:'scale(1.12)',offset:.4},{opacity:1,transform:'none'}],hit(i),.7,'ease-out','forwards');A(e.firstChild,[{opacity:0,transform:'scale(.2) rotate(-40deg)'},{opacity:1,transform:'none'}],hit(i),.5);F('pop',hit(i),10)}
    else{A(e,[{opacity:0,transform:'translateY(700px) rotate('+(i%2?9:-9)+'deg)'},{opacity:1,transform:'none'}],a,.8);F('tick',hit(i),i*9);A(el('<div style="position:absolute;right:-22px;bottom:-22px;width:64px">'+tick.replace('width="44" height="44"','width="64" height="64"').replace('rx="4"','rx="22"').replace(' pathLength="1" stroke-dasharray="1"','')+'</div>',e),[{opacity:0,transform:'scale(.2)'},{opacity:1,transform:'none'}],hit(i),.4)}
    fade(el('<div class="under" style="left:'+(X-18)+'px;width:'+(w+36)+'px;top:'+(y+h+46)+'px'+(o.missing?';color:var(--head)':'')+'">'+E(o.text)+'</div>',s),a+.4)})
  const b=el('<div class="beam" style="left:'+(x0-30)+'px;top:'+(y-40)+'px;height:'+(h+80)+'px"></div>',s);A(b,[{opacity:0,transform:'none'},{opacity:1,offset:.08},{opacity:1,offset:.92},{opacity:0,transform:'translateX('+(N*(w+36)+20)+'px)'}],scan,dur,'linear');F('whoosh',scan,dur)}}
// an animation of its own, from a file next to the JSON: all times count from the start of the scene (references/animation.md)
KIND.custom={sec:6,out:'push',go(s,at,d,n,len){const move=(e,k,t,dur,ease=OUT,fill='both')=>A(e,k,at+t,dur,ease,fill)
  const cam=el('<div class="cam"></div>',s);let last='none'
  const k={stage:s,cam,scene:d,len,pictures:d.pictures,drawings:d.drawings,add:(h,p=cam)=>el(h,p),move,ARRIVE:OUT,TRAVEL:IO,LEAVE:'cubic-bezier(.6,0,.9,.4)'
    ,fly:(e,from,t,dur=.8)=>{const a=[e.offsetLeft+e.offsetWidth/2,e.offsetTop+e.offsetHeight/2];move(e,[{transform:'translate('+(from[0]-a[0])+'px,'+(from[1]-a[1])+'px) scale('+(from[2]??1)+')'},{transform:'none'}],t,dur,IO)}
    ,zoom:(x,y,z,t,dur=1)=>{const to='translate('+(1390-x*z)+'px,'+(540-y*z)+'px) scale('+z+')';move(cam,[{transform:last},{transform:to}],t,dur,IO,last==='none'?'both':'forwards');last=to}
    ,draw:(e,t,dur)=>lines(e,at+t,dur),count:(t,v,dur,f)=>up(at+t,v,dur,f),text:t=>text(s,at+t,d,n),head:t=>head(s,at+t,d,n),sound:(name,t,v)=>F(name,at+t,v),every:f=>ticks.push(t=>f(t-at)),warn:m=>warn.push(n+': '+m)}
  try{new Function('k',d.code)(k)}catch(e){throw new Error(n+', '+d.file+': '+e.message)}}}
window.build=()=>{let T=0;S.forEach((d,i)=>{const K=KIND[d.type],n='Scene '+(i+1)+' ('+d.type+')',base=typeof K.sec==='function'?K.sec(d):K.sec,len=Math.max(d.least??0,d.seconds??Math.min(10,Math.max(base,read(d)))),at=T,end=T+len,last=i===S.length-1,s=el('<div class="sc"></div>',root),out=last?'none':d.out??K.out
  starts.push(at);K.go(s,at,d,n,len);ticks.push(t=>s.style.visibility=t>=at&&(t<end||last)?'visible':'hidden');marks.push(end-.45);T=end
  if(out==='wipe'){F('whoosh',end-.42,.95);const w=document.querySelector('.wipe');A(w,[{transform:'translateX(-101%)'},{transform:'translateX(0)'}],end-.42,.42,IO,'forwards');A(w,[{transform:'translateX(0)'},{transform:'translateX(101%)'}],end,.5,IO,'forwards')}
  if(out==='push')F('whoosh',end-.35,.6)||A(s,[{transform:'none',opacity:1},{transform:'translateY(-90px)',opacity:0}],end-.32,.32,'cubic-bezier(.6,0,.9,.4)','forwards')})
  A(document.querySelector('.time'),[{transform:'scaleX(0)'},{transform:'none'}],0,T,'linear');A(document.querySelector('.glow'),[{transform:'none'},{transform:'translate(-900px,200px)'}],0,T,'ease-in-out')
  const q=t=>t/TEMPO;return{total:q(T),warn,marks:marks.map(q),fx:fx.map(([k,t,v])=>[k,q(t),v]),starts:starts.map(q)}}
window.seek=t=>{t*=TEMPO;anims.forEach(a=>a.currentTime=t*1000);ticks.forEach(f=>f(t))}
S.forEach((d,i)=>{const src=d.frames?.[0]??d.images?.[0]??d.before??d.image;if(src){const p=new Image();p.dataset.p='Scene '+(i+1)+' ('+d.type+')';p.src=src;p.style.display='none';document.body.append(p)}})
}</script>`

const OUT_FILE = at(spec.out ?? NAME + '.mp4'); mkdirSync(dirname(OUT_FILE), { recursive: true })
const chromium = playwright(), args = ['--force-color-profile=srgb']
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, channel: 'chrome' })).catch(e => stop(`No browser for Playwright: npx --prefix ${CACHE} playwright install chromium\n${e.message.split('\n')[0]}`))
const open = async () => {
  const p = await browser.newPage({ viewport: { width: W, height: H } }); p.on('pageerror', e => stop('Page error: ' + e.message))
  await p.setContent(html, { waitUntil: 'load' }); await p.evaluate(async () => { await Promise.all([document.fonts.load('400 40px ' + getComputedStyle(document.documentElement).getPropertyValue('--T')), document.fonts.load('600 40px ' + getComputedStyle(document.documentElement).getPropertyValue('--X'))]).catch(() => {}); await Promise.all([...document.images].map(i => i.decode())) })
  return [p, await p.evaluate(() => build())]
}
const tmp = mkdtempSync(join(tmpdir(), 'update-video-')), frame = (p, name, quality = 93) => p.screenshot({ path: join(tmp, name), type: 'jpeg', quality })
const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a])
try {
  const [first, info] = await open(), secs = Math.round(info.total)
  console.log(`${scenes.length} scenes, ${secs} seconds${talks ? ', with a voice' : SOUND ? ', with sounds' : ''}`); [...notes, ...info.warn].forEach(w => console.log('FIX  ' + w)); if (secs > 100) console.log('NOTE longer than 100 seconds: people stop watching')
  if (CHECK) {
    for (const [i, t] of info.marks.entries()) { await first.evaluate(t => seek(t), t); await frame(first, String(i).padStart(3, '0') + '.jpg', 85) }
    const cols = Math.min(3, info.marks.length), out = join(ROOT, NAME + '-check.png')
    ff('-framerate', '1', '-i', join(tmp, '%03d.jpg'), '-vf', `scale=640:-2,tile=${cols}x${Math.ceil(info.marks.length / cols)}:padding=8:color=gray`, '-frames:v', '1', out); console.log('Look at ' + out)
    // the movement: two small pictures for each second, so that a bad flight or zoom shows before the render
    const n = Math.floor(info.total * 2), all = [first, ...await Promise.all(Array.from({ length: 3 }, async () => (await open())[0]))]; let k = 0
    await Promise.all(all.map(async p => { while (k < n) { const i = k++; await p.evaluate(t => seek(t), (i + 0.5) / 2); await frame(p, 'm' + String(i).padStart(4, '0') + '.jpg', 70) } }))
    const move = join(ROOT, NAME + '-motion.png'); ff('-framerate', '1', '-i', join(tmp, 'm%04d.jpg'), '-vf', `scale=320:-2,tile=8x${Math.ceil(n / 8)}:padding=4:color=gray`, '-frames:v', '1', move); console.log('Look at ' + move + ' (two pictures a second)'); if (PAGE) console.log('NOTE --check makes no page: run again with --page alone')
  } else {
    const n = Math.round(info.total * FPS), pages = [first, ...await Promise.all(Array.from({ length: Math.min(6, Math.max(1, cpus().length >> 1)) - 1 }, async () => (await open())[0]))]; let next = 0
    await Promise.all(pages.map(async p => { while (next < n) { const i = next++; await p.evaluate(t => seek(t), i / FPS); await frame(p, String(i).padStart(5, '0') + '.jpg') } }))
    const out = OUT_FILE, base = out.replace(/\.[^./\\]+$/, ''), poster = base + '-poster.jpg'
    const sound = join(tmp, 'sound.f32'); if (SOUND) writeFileSync(sound, mix(info))
    ff('-framerate', String(FPS), '-i', join(tmp, '%05d.jpg'), ...(SOUND ? ['-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', sound, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000', '-c:a', 'aac', '-b:a', '160k', '-ac', '2'] : []), '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out)
    copyFileSync(join(tmp, String(Math.min(n - 1, Math.round(1.9 * FPS))).padStart(5, '0') + '.jpg'), poster); console.log('Video ' + out)
    if (PAGE) {
      const dir = base + '-page', e = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), name = e(spec.title ?? spec.scenes[0].title).replace(/\s+/g, ' ')
      mkdirSync(dir, { recursive: true }); copyFileSync(out, join(dir, 'video.mp4')); copyFileSync(poster, join(dir, 'poster.jpg'))
      writeFileSync(join(dir, 'index.html'), `<!DOCTYPE html>
<html lang="${e(spec.lang ?? 'en')}"><head><meta charset="utf-8"><title>${name}</title><meta name="viewport" content="width=device-width,initial-scale=1">
<style>*{box-sizing:border-box}body{margin:0;background:${B.bg};color:${B.ink};font:18px/1.5 system-ui,sans-serif;min-height:100vh;display:grid;align-content:center;padding:32px 20px}main{width:min(1200px,100%);margin:auto}h1{margin:0;font-size:clamp(28px,5vw,48px);line-height:1.1;color:${B.title ?? B.accent}}p{margin:10px 0 0}video{display:block;width:100%;aspect-ratio:16/9;margin-top:24px;border-radius:8px;background:#000}video:focus-visible{outline:3px solid ${B.accent};outline-offset:3px}</style></head>
<body><main><h1>${name}</h1>${spec.note ? `<p>${e(spec.note)}</p>` : ''}<video controls playsinline preload="metadata" poster="poster.jpg" src="video.mp4" aria-label="Video, ${secs} seconds, ${SOUND ? 'with sound' : 'no sound'}"></video><p>About ${secs} seconds, ${SOUND ? 'with sound' : 'no sound'}.</p></main></body></html>
`); console.log('Page ' + dir)
    }
  }
} finally { await browser.close(); rmSync(tmp, { recursive: true, force: true }) }
