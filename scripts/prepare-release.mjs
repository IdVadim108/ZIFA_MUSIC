import {readFile,writeFile,readdir,stat} from 'node:fs/promises'
import {createHash} from 'node:crypto'
const files=(await readdir('dist/assets')).sort().map(f=>'assets/'+f)
const html=await readFile('dist/index.html','utf8')
const manifest=JSON.parse(await readFile('dist/manifest.webmanifest','utf8'))
if(!html.includes('ZIFA MUSIC')||!html.includes('manifest.webmanifest')||manifest.start_url!=='./'||manifest.scope!=='./'||!files.some(f=>f.endsWith('.js'))||!files.some(f=>f.endsWith('.css')))throw new Error('Invalid app shell')
for(const icon of [...manifest.icons.map(x=>x.src),'icons/apple-touch-icon.png','icons/favicon.ico'])if(!(await stat('dist/'+icon)).size)throw new Error('Missing icon: '+icon)
const sw=await readFile('dist/zifa-sw.js','utf8')
if(!sw.includes('__ZIFA_RELEASE__')||!sw.includes('/*__ZIFA_PRECACHE__*/[]'))throw new Error('Run Vite build before prepare-release')
const hash=createHash('sha256').update(html).update(sw).update(files.join('\n')).digest('hex').slice(0,16)
const release=(process.env.GITHUB_SHA||hash).slice(0,16)
await writeFile('dist/zifa-sw.js',sw.replace('__ZIFA_RELEASE__',release).replace('/*__ZIFA_PRECACHE__*/[]',JSON.stringify(files)))
await writeFile('dist/.nojekyll','')
console.log('Validated ZIFA MUSIC release '+release+'; '+files.length+' assets precached')
