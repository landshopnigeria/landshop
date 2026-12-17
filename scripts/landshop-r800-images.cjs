// Makes the 800 px copies used by apps/website/lib/responsive-image.ts. Run from apps/website/public: node ../../../scripts/landshop-r800-images.cjs <image paths>
const sharp=require('sharp');const fs=require('fs');const path=require('path');
(async()=>{let tot=0;const list=[];for(const f of process.argv.slice(2)){const out=path.join('r800',f);fs.mkdirSync(path.dirname(out),{recursive:true});
await sharp(f).resize({width:800,withoutEnlargement:true}).webp({quality:78,effort:6}).toFile(out);const s=fs.statSync(out).size;tot+=s;list.push('/'+f);}
console.log('files',list.length,'KB',Math.round(tot/1024));fs.writeFileSync('/tmp/r800-list.json',JSON.stringify(list));})();
