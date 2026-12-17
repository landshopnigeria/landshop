import {build} from '/tmp/tools/node_modules/esbuild/lib/main.js';
import fs from 'fs';
await build({entryPoints:['entry.tsx'],bundle:true,outdir:'out',format:'esm',minify:true,jsx:'automatic',loader:{'.png':'dataurl'},
 nodePaths:['/home/user/landshop/node_modules'],define:{'process.env.NODE_ENV':'"production"','process.env.NEXT_PUBLIC_SUPABASE_URL':'""','process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY':'""',
 __HOME__:JSON.stringify(fs.readFileSync('home.html','utf8')),__ABOUT__:JSON.stringify(fs.readFileSync('about.html','utf8'))},logLevel:'warning'});
fs.writeFileSync('out/index.html','<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Landshop Visual Studio preview</title><link rel="stylesheet" href="entry.css"></head><body style="margin:0"><div id="app"></div><script type="module" src="entry.js"></script></body></html>');
