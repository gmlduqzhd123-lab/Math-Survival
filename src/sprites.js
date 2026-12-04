// User-supplied transparent PNGs. Decode once and keep small game render copies.
export const SPRITE_IDS=['healing-heart','invincibility-shield','math-magnet','math-boomerang','pencil-sword','knowledge-staff','math-bomb','speed-boots','knowledge-book','freeze-clock','treasure-chest','magic-quill'];
export const ITEM_SPRITES={heart:'healing-heart',shield:'invincibility-shield',freeze:'freeze-clock',magnet:'math-magnet',bomb:'math-bomb',speed:'speed-boots',expBook:'knowledge-book',rainbow:'pencil-sword',clock:'freeze-clock',chest:'treasure-chest',feather:'magic-quill'};
export const CHARACTER_GEAR={explorer:'pencil-sword',mage:'knowledge-staff',guardian:'invincibility-shield'};
export const WEAPON_SPRITES={storm:'knowledge-staff',compass:'math-boomerang',fraction:'invincibility-shield',lightning:'knowledge-staff'};
const cache=new Map(),failed=new Set(),pending=new Map();
export function spriteURL(id){return SPRITE_IDS.includes(id)?new URL('./assets/sprites/'+id+'.png',import.meta.url).href:'';}
export function spriteMarkup(id){return id?`<img class="spriteIcon" src="${spriteURL(id)}" alt="" width="64" height="64" loading="lazy" decoding="async">`:'';}
export function spriteStatus(){return {ready:[...cache.keys()],failed:[...failed],renderSize:128};}
function loadSprite(id){
 if(pending.has(id))return pending.get(id);
 const load=(async()=>{
  try{const img=new Image();img.src=spriteURL(id);await img.decode();
   const tile=document.createElement('canvas');tile.width=tile.height=128;tile.dataset.sprite=id;
   const ctx=tile.getContext('2d');ctx.drawImage(img,0,0,128,128);cache.set(id,tile);
  }catch{failed.add(id);}
 })();
 pending.set(id,load);return load;
}
export function loadSprites(){return Promise.all(SPRITE_IDS.map(loadSprite));}
if(typeof window!=='undefined')window.addEventListener('online',()=>{for(const id of failed)pending.delete(id);failed.clear();});
export function drawSprite(ctx,id,x,y,size,angle=0){
 const image=cache.get(id);if(!image){if(SPRITE_IDS.includes(id))loadSprite(id);return false;}
 if(angle){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.drawImage(image,-size/2,-size/2,size,size);ctx.restore();}
 else ctx.drawImage(image,x-size/2,y-size/2,size,size);
 return true;
}
