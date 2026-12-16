import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, quantize, textureCompress, metalRough } from '@gltf-transform/functions';
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const base = 'https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/';
const dir = 'public/models/props';
mkdirSync(dir,{recursive:true});
for(const [name,folder,id,title,artist] of [["daily_key","133","aeb6b20f890a4ea68b9720c213995984","KEY","spooneystone"],["daily_cup","021","6e6432980e0944219434b81cbc67eacb","Low Poly Coffee Cup","kenny_pizza"],["daily_bag","027","0b795895343b44b69191ef9b55b35840","Backpack - Low Poly PBR [1 of 2]","RETROSPEC"],["daily_light","144","98f0519806ff4c4bbfcb9c1c7a922896","Flashlight","donnichols"]]) {
  const data = execFileSync('curl',['--retry','3','-fsSL',base+'000-'+folder+'/'+id+'.glb'],{maxBuffer:64000000});
  const doc = await io.readBinary(data);
  const root = doc.getRoot();
  if (!root.listScenes().length || root.listTextures().some(t=>t.getURI().includes('://'))) throw Error('External dependencies');
  for(const a of root.listAnimations()) a.dispose();
  await doc.transform(metalRough(), prune(), dedup(), weld(), quantize({quantizePosition:14, quantizeTexcoord:12}),prune());
  const {min,max}=getBounds(root.listScenes()[0]);
  const size=max.map((v,i)=>v-min[i]);
  if(size.some(v=>!Number.isFinite(v)||v<=0))throw Error('Invalid dimensions');
  doc.getRoot().getAsset().copyright=artist+' / '+title+' / CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ https://sketchfab.com/3d-models/'+id+' (optimized)';
  await doc.transform(textureCompress({encoder:sharp,targetFormat:'webp',resize:[256,256],quality:76}));
  const glb = await io.writeBinary(doc);
  console.log('Asset',name,glb.length,JSON.stringify(size),root.listExtensionsRequired().map(x=>x.extensionName).join(','));
  writeFileSync(dir+'/'+name+'.glb',glb);
}
