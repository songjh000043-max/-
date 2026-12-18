// Photos, sound and video files live in Cloud Storage for Firebase (2026-12-19, user: room for ~10GB); the synced record keeps only a link per file.
// Files are named by the hash the record already uses as their id (u/<uid>/m/<sha256>.<ext>), so uploading the same file twice is a no-op,
// and the storage rules never allow a file to be replaced or deleted from the app.
const SDK='https://www.gstatic.com/firebasejs/11.10.0/firebase-storage.js';
const EXT={'image/jpeg':'jpg','image/png':'png','image/gif':'gif','image/webp':'webp','audio/mpeg':'mp3','audio/mp4':'m4a','audio/x-m4a':'m4a','audio/aac':'aac','audio/wav':'wav','audio/x-wav':'wav','audio/ogg':'ogg','audio/webm':'webm','audio/flac':'flac','video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov','video/ogg':'ogv','video/x-m4v':'m4v'};
export const STORE_URL=/^https:\/\/firebasestorage\.googleapis\.com\//i;
let mod=null;
export function makeMediaStore(app,config,uid){
 if(!app||!config?.storageBucket||!uid)return null;
 let storage=null,offUntil=0;
 const load=async()=>{mod??=await import(SDK);storage??=mod.getStorage(app);return mod};
 return {uid,
  get ready(){return Date.now()>=offUntil},
  async put(key,dataURL){
   if(Date.now()<offUntil)throw Error('사진 저장소를 잠시 쓸 수 없어요.');
   const type=(String(dataURL).match(/^data:([^;,]+)/)?.[1]||'').toLowerCase();if(!/^[a-f0-9]{64}$/.test(key)||!/^(image|audio|video)\//.test(type))throw Error('올릴 수 없는 파일');
   const m=await load(),r=m.ref(storage,'u/'+uid+'/m/'+key+'.'+(EXT[type]||type.split('/')[1].replace(/[^a-z0-9]/g,'').slice(0,5)||'bin'));
   try{return await m.getDownloadURL(r)}catch(e){if(e?.code!=='storage/object-not-found'){offUntil=Date.now()+30*60e3;throw e}} // no bucket yet, rules, billing: try again in 30 minutes
   const blob=await (await fetch(dataURL)).blob();
   try{await m.uploadBytes(r,blob,{contentType:type,cacheControl:'public, max-age=31536000, immutable'})}catch(e){if(/unauthorized|quota|billing|project-not-found|bucket-not-found/i.test(String(e?.code)))offUntil=Date.now()+30*60e3;throw e}
   return m.getDownloadURL(r)
  }}
}
