import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {lstatSync, readFileSync, readdirSync, realpathSync} from 'node:fs'
import {resolve, relative, isAbsolute, sep} from 'node:path'
import {pathToFileURL} from 'node:url'

export const digest = b => createHash('sha256').update(b).digest('hex')
const blocked = /(?:\.git(?:hub)?[\\/]|\bfile:\/\/|(?:^|[^A-Za-z])(?:[A-Za-z]:[\\/]+Users[\\/]|\/(?:Users|home)\/[^/]+\/)|sourceMappingURL\s*=|-----BEGIN [^-\n]*PRIVATE KEY-----|github_pat_[a-zA-Z0-9_]{20,}|gh[pousr]_[a-zA-Z0-9]{25,})/i
const textFile = /\.(?:html?|js|mjs|css|json|svg|txt|xml|atlas|webmanifest|gltf|csv|vtt|fnt)$/i
const asset = /\.(?:html?|js|mjs|css|json|svg|txt|xml|atlas|webmanifest|gltf|csv|vtt|fnt|glb|bin|data|wasm|ktx2?|basis|png|jpe?g|gif|webp|avif|ico|bmp|woff2?|ttf|otf|eot|mp3|m4a|wav|ogg|oga|aac|opus|mp4|webm|ogv|flac|webmanifest)$/i
export function githubIdentity(remote){
  const parts=/^(?:git@github\.com:|ssh:\/\/git@github\.com(?::22)?\/|ssh:\/\/git@ssh\.github\.com:443\/|https:\/\/github\.com(?::443)?\/)([a-z0-9][a-z0-9-]*)\/([a-z0-9_.-]+?)\/?$/i.exec(remote)
  const repo=parts?.[2].replace(/\.git$/i,'')
  return repo&&!/^\.+$/.test(repo)?{owner:parts[1],repo}:null
}
export function ownerOf(dir) {
  if(/^[a-z0-9][a-z0-9-]*$/i.test(process.env.GITHUB_REPOSITORY_OWNER||''))return process.env.GITHUB_REPOSITORY_OWNER
  try {
    const remote=execFileSync('git',['remote','get-url','origin'],{cwd:dir,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()
    return githubIdentity(remote)?.owner || ''
  } catch { return '' }
}
export function checkPrivacy(input, owner) {
  let s=input
  const name=owner?.toLowerCase()
  for(let pass=0;pass<3;pass++) {
    const value=s.toLowerCase()
    if (blocked.test(s) || (name && (name.length>=4 ? value.includes(name) :
        new RegExp('(?:^|[^a-z0-9-])'+name+'(?:$|[^a-z0-9-])').test(value))))
      throw Error('Private identifier, local path, source map or credential detected. Inspect the build locally.')
    const decoded=s.replace(/(?:%|\\x)([0-9a-f]{2})|\\u([0-9a-f]{4})/ig,(_,a,b)=>String.fromCharCode(parseInt(a||b,16)))
      .replace(/&#(x[0-9a-f]+|\d+);/ig,(_,v)=>String.fromCharCode(v[0].toLowerCase()==='x'?parseInt(v.slice(1),16):Number(v)))
    if (decoded===s) break
    s=decoded
  }
}
export function bundle(output, root=process.cwd(), owner=ownerOf(root)) {
  const home=realpathSync(root), dir=resolve(home,output)
  const rel=relative(home,dir)
  if(!rel || rel.startsWith('..'+sep) || rel==='..' || isAbsolute(rel)) throw Error('Select a dedicated build directory or one HTML file inside this project')
  let cursor=home
  for(const segment of rel.split(sep)) {
    cursor=resolve(cursor,segment)
    if(lstatSync(cursor).isSymbolicLink()) throw Error('Build must not contain links')
  }
  const files=Object.create(null), assets=new Map()
  function walk(full,key) {
    const stat=lstatSync(full)
    if(stat.isSymbolicLink() || key.split('/').some(k=>k.startsWith('.')||k==='node_modules'||k==='_publish'||k==='_game') ||
       /[\\?#:%\x00-\x1f]/.test(key)) throw Error('Hidden, linked, reserved or unsafe distribution entry')
    if(stat.isDirectory()){
      for(const child of readdirSync(full).sort()) walk(resolve(full,child),key?key+'/'+child:child)
      return
    }
    if(!stat.isFile() || !asset.test(key) || /(?:^|\/)(?:package(?:-lock)?\.json|tsconfig\.json)$/i.test(key))
      throw Error('Unexpected file type. Supply only runtime assets, without sources or build metadata.')
    if(!stat.size||stat.size>16*1024*1024)throw Error('Each runtime file must contain 1 byte to 16 MiB')
    checkPrivacy(key,owner)
    const bytes=readFileSync(full)
    if(textFile.test(key)) checkPrivacy(bytes.toString('utf8'),owner)
    else if(owner && bytes.toString('latin1').toLowerCase().includes(owner.toLowerCase()) && owner.length>=5)
      throw Error('Owner name present in binary metadata or asset. Review before publishing.')
    const hash=digest(bytes)
    files[key]=hash
    assets.set(hash,bytes)
  }
  if(lstatSync(dir).isFile() && !/\.html?$/i.test(dir))throw Error('Expected a standalone HTML file')
  walk(dir,lstatSync(dir).isFile()?'index.html':'')
  const index=assets.get(files['index.html'])?.toString('utf8') || ''
  if(!/<html\b|<!doctype\s+html|<body\b|<canvas\b|<script\b/i.test(index))throw Error('Game entry HTML missing')
  if(Object.keys(files).length>400) throw Error('Over 400 files. Consolidate assets or adapt the receiver and validator together.')
  const localUrl=(value,base)=>{
    try{return new URL(value,base)}catch{throw Error('Invalid resource URL')}
  }
  const origin='https://bundle.invalid'
  const base=localUrl(index.match(/<base\b[^>]*?\shref\s*=\s*["']([^"']+)["']/i)?.[1]||'/',origin)
  if(base.origin!==origin||base.username||base.password)throw Error('Use a same-origin base URL')
  for(const match of index.matchAll(/<(?:img|script|source|link|video|audio|iframe|embed)\b[^>]*?\s(?:src|href)\s*=\s*["']([^"']+)["']/gi)){
    const url=localUrl(match[1],base)
    if(url.protocol==='data:')continue
    if(url.origin!==origin||url.username||url.password)throw Error('Unexpected external resource in the entry HTML. Review before publishing.')
    const name=decodeURIComponent(url.pathname.slice(1))||'index.html'
    if(!Object.hasOwn(files,name))throw Error('Missing local resource referenced by entry HTML')
  }
  const manifest=Buffer.from(JSON.stringify({files}))
  return {assets,files,manifest,version:digest(manifest)}
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const b=bundle(process.argv[2]||'dist')
    console.log('Validated '+Object.keys(b.files).length+' runtime files.')
  } catch(e) { console.error(e.code?'Cannot read the distribution.':e.message); process.exitCode=1 }
}
