import {createPrivateKey,sign} from 'node:crypto'
import {setTimeout as sleep} from 'node:timers/promises'
import {pathToFileURL} from 'node:url'
import {bundle,digest,checkPrivacy} from './bundle.mjs'

export function signedUpload(action,data,sequence,key,time=Date.now()){
  const hash=digest(data)
  const signed=Buffer.from(['game-1',action,sequence,time,hash].join('\n'))
  const proof=sign('sha256',signed,{key,dsaEncoding:'ieee-p1363'})
  return {method:'POST',redirect:'error',body:data,headers:{
    'content-type':'application/octet-stream','x-game-proof':proof.toString('base64'),
    'x-game-time':String(time),'x-game-digest':hash,'x-game-sequence':String(sequence)
  }}
}
export async function publish(output,branch,send=fetch){
  const {GAME_PUBLISH_URL,GAME_SIGNING_KEY,GITHUB_REF,GITHUB_RUN_NUMBER:seq,GITHUB_REPOSITORY_OWNER}=process.env
  if(!branch||GITHUB_REF!=='refs/heads/'+branch || !/^[1-9]\d{0,13}$/.test(seq) ||
     !GAME_SIGNING_KEY || !GAME_PUBLISH_URL || !GITHUB_REPOSITORY_OWNER) throw Error('Unexpected deployment context')
  const url=new URL(GAME_PUBLISH_URL)
  if(url.protocol!=='https:' || url.username || url.password || url.origin!==GAME_PUBLISH_URL) throw Error('Invalid destination')
  if(/(^|\.)(github\.io|github\.com|githubusercontent\.com)$/i.test(url.hostname.replace(/\.$/,'')))throw Error('Expected an independent site')
  checkPrivacy(url.href,GITHUB_REPOSITORY_OWNER)
  const key=createPrivateKey({key:Buffer.from(GAME_SIGNING_KEY,'base64'),format:'der',type:'pkcs8'})
  const release=bundle(output)
  const post=async (action,data)=>{
    let status=0
    for(let attempt=0;attempt<4;attempt++){
      if(attempt)await sleep(750*2**attempt)
      try{
        const res=await send(url.origin+'/_publish/'+action,{
          ...signedUpload(action,data,seq,key),signal:AbortSignal.timeout(50000)
        })
        status=res.status
        if(res.ok && (await res.text()).trim()===digest(data))return
        if(status<500 && status!==429)break
      }catch{status=0}
    }
    console.error('Publication step '+action+' failed (HTTP '+status+').')
    throw Error('Rejected')
  }
  const queue=[...release.assets.values()]
  const transfer=async()=>{while(queue.length)await post('asset',queue.pop())}
  await Promise.all(Array.from({length:4},transfer))
  await post('activate',release.manifest)
  for(let i=0;i<5;i++){
    try{
      const res=await send(url.origin+'/?check='+release.version.slice(0,18)+'-'+i,
        {redirect:'error',signal:AbortSignal.timeout(18000),cache:'no-store'})
      const html=await res.text()
      if(res.ok && res.headers.get('x-game-version')===release.version && html.length>0){
        console.log('Verified current game release.')
        return release.version
      }
    }catch{}
    await sleep(2400)
  }
  console.error('Activation accepted. Recheck the site before retrying.')
  throw Error('Verification incomplete')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  publish(process.argv[2],process.argv[3]).catch(()=>{
    console.error('Publish failed. Check validated output, configured secrets and receiver status.')
    process.exitCode=1
  })
}
