import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
const files = (await readdir('dist', { recursive: true, withFileTypes: true })).filter(f=>f.isFile())
const shell = files.map(f=> (f.parentPath+'/'+f.name).replaceAll('\\','/').replace(/^.*?dist\//,'/')).filter(p=>p!='/sw.js' && !p.endsWith('.map'))
const hash = createHash('sha256')
for (const path of shell.sort()) hash.update(await readFile('dist'+path))
const worker = await readFile('scripts/worker.js','utf8')
hash.update(worker)
await writeFile('dist/sw.js', 'const cacheName = "pis7-'+hash.digest('hex').slice(0,20)+'";\nconst shell = '+JSON.stringify(shell)+';\n'+worker)
