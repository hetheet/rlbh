// One command: npm run webp
// Converts every PNG / JPG / JPEG in src and public to WebP (visually lossless quality),
// updates every reference in your code, and moves the originals to /_original-images
// (git-ignored backup) so nothing is lost.
// Phone photos (4032px wide) are limited to MAX_SIZE on the long edge - invisible on
// screen, but the main reason a site lags. Set MAX_SIZE = 0 to never resize.
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const ROOT = process.cwd()
const IMAGE_DIRS = ['src', 'public']
const CODE_DIRS = ['src']
const CODE_FILES = ['index.html']
const CODE_EXT = new Set(['.js', '.jsx', '.ts', '.tsx', '.css', '.html', '.json'])
const IMG_EXT = new Set(['.png', '.jpg', '.jpeg'])
const BACKUP = path.join(ROOT, '_original-images')
const MAX_SIZE = 2400

const walk = (dir) => {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name)
    return e.isDirectory() ? walk(p) : [p]
  })
}

const kb = (n) => `${(n / 1024).toFixed(0)} KB`
const renames = [] // { from: 'g2.PNG', to: 'g2.webp' }
let before = 0
let after = 0

const images = IMAGE_DIRS.flatMap(walk).filter((f) => IMG_EXT.has(path.extname(f).toLowerCase()))
console.log(`Found ${images.length} images\n`)

for (const file of images) {
  const ext = path.extname(file)
  const out = file.slice(0, -ext.length) + '.webp'
  const rel = path.relative(ROOT, file)

  if (fs.existsSync(out)) {
    console.log(`SKIP  ${rel}  (a .webp with the same name already exists)`)
    continue
  }

  const isPng = ext.toLowerCase() === '.png'
  const make = (opts) => {
    let img = sharp(file).rotate() // keeps iPhone photo orientation correct
    if (MAX_SIZE) img = img.resize({ width: MAX_SIZE, height: MAX_SIZE, fit: 'inside', withoutEnlargement: true })
    return img.webp({ effort: 6, ...opts }).toBuffer()
  }
  let buf = await make(
    isPng ? { quality: 95, nearLossless: true, alphaQuality: 100 } : { quality: 92, smartSubsample: true }
  )
  // some PNGs are already tiny; try high-quality lossy WebP before giving up
  if (isPng && buf.length >= fs.statSync(file).size) {
    buf = await make({ quality: 92, alphaQuality: 100, smartSubsample: true })
  }

  const orig = fs.statSync(file).size
  if (buf.length >= orig) {
    console.log(`KEEP  ${rel}  (webp would be bigger, left as is)`)
    continue
  }

  fs.writeFileSync(out, buf)
  const backupPath = path.join(BACKUP, path.relative(ROOT, file))
  fs.mkdirSync(path.dirname(backupPath), { recursive: true })
  fs.renameSync(file, backupPath)

  before += orig
  after += buf.length
  renames.push({ from: path.basename(file), to: path.basename(out) })
  console.log(`OK    ${rel}  ${kb(orig)} -> ${kb(buf.length)}`)
}

// Update references in code
const codeFiles = [
  ...CODE_DIRS.flatMap(walk).filter((f) => CODE_EXT.has(path.extname(f).toLowerCase())),
  ...CODE_FILES.map((f) => path.join(ROOT, f)).filter((f) => fs.existsSync(f)),
]
let touched = 0
for (const f of codeFiles) {
  let txt = fs.readFileSync(f, 'utf8')
  const orig = txt
  for (const { from, to } of renames) {
    const esc = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    txt = txt.replace(new RegExp(`(?<![\\w.-])${esc}(?![\\w])`, 'g'), to)
  }
  if (txt !== orig) {
    fs.writeFileSync(f, txt)
    touched++
  }
}

// keep backup out of git
const gi = path.join(ROOT, '.gitignore')
const giTxt = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf8') : ''
if (!giTxt.includes('_original-images')) {
  fs.writeFileSync(gi, giTxt.replace(/\s*$/, '\n') + '_original-images\n')
}

console.log(
  `\nDone. ${renames.length} images converted, ${touched} code files updated.\n` +
    `Size: ${kb(before)} -> ${kb(after)}  (saved ${before ? Math.round((1 - after / before) * 100) : 0}%)\n` +
    `Originals backed up in /_original-images`
)