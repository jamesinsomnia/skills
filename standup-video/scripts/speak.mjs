// Natural voices (Kokoro, Apache 2.0), all on this computer. render.mjs calls it: node speak.mjs FOLDER jobs.json
// FOLDER has kokoro-js in node_modules, and keeps the model. jobs: [{ "text", "voice", "speed", "out" }]
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
const [, , dir, jobs] = process.argv, require = createRequire(join(dir, 'x.js'))
const { KokoroTTS } = require('kokoro-js'), { env } = createRequire(require.resolve('kokoro-js'))('@huggingface/transformers')
env.cacheDir = join(dir, 'models')
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' })
for (const j of JSON.parse(readFileSync(jobs, 'utf8'))) await (await tts.generate(j.text, { voice: j.voice, speed: j.speed })).save(j.out)
