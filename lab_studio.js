import { createResearcherAsset, createLabAsset, mergeAssetGeometry, hexToRgb, LAB_MATERIALS } from './lab_geometry.js';
import { assetToGlb, assetToObj, assetToStl, analyzePrintability, animationPose } from './lab_exporters.js';
import { buildLabKit, RESEARCHER_PROMPT, LAB_PROMPT } from './lab_kit.js';
import { createZipBlob, downloadBlob } from './zip_builder.js';
import { downloadBytes } from './mesh_factory.js';

export function createLabStudio({ t, notify, getFiles, mergeFiles }) {
  const byId=(id)=>document.getElementById(id);
  let researcher,lab,kit=[],selectedFile='',view='combined',clip='Idle',playing=true,skeleton=false,time=0,lastFrame=0,rotation={x:-.42,y:.65},zoom=1,drag=null,promptTab='researcher',frameId=0;
  const prompts={researcher:RESEARCHER_PROMPT,lab:LAB_PROMPT};
  let resizeTimer=0;

  function status(key,state='',values={}){const node=byId('labStatus');if(!node)return;node.textContent=t(key,values);node.dataset.state=state;}
  function currentAsset(){return view==='researcher'?researcher:view==='lab'?lab:null;}
  function rebuild(){
    const experiments=Math.max(1,Math.min(6,Math.round(Number(byId('labExperiments')?.value)||3)));
    researcher=createResearcherAsset({name:byId('labResearcherName')?.value.trim()||'Humanoid Researcher'});
    lab=createLabAsset({name:byId('labEnvironmentName')?.value.trim()||'Cyberpunk Research Lab',experiments});
    byId('labResearcherCardTitle').textContent=researcher.name;byId('labEnvironmentCardTitle').textContent=lab.name;byId('labExperimentCount').textContent=String(experiments);
    byId('labResearcherTris').textContent=researcher.metrics.triangles.toLocaleString();byId('labResearcherVerts').textContent=researcher.metrics.vertices.toLocaleString();
    byId('labEnvironmentTris').textContent=lab.metrics.triangles.toLocaleString();byId('labEnvironmentVerts').textContent=lab.metrics.vertices.toLocaleString();
    const printHeight=Math.max(20,Math.min(400,Number(byId('labHeight')?.value)||150));
    kit=buildLabKit(researcher,lab,experiments,prompts,printHeight);selectedFile=kit[0]?.path||'';renderKit();updateStats();status('lab.rebuilt','success',{count:kit.length});
    mergeFiles?.(kit);notify(t('lab.rebuilt',{count:kit.length}));
  }
  function updateStats(){const meshes=view==='combined'?[researcher,lab]:[currentAsset()].filter(Boolean);const triangles=meshes.reduce((sum,asset)=>sum+asset.metrics.triangles,0);byId('labMeshStats').textContent=t('lab.triangleCount',{count:triangles.toLocaleString()});}
  function renderKit(){
    const list=byId('labFileList');if(!list)return;list.replaceChildren();byId('labFileCount').textContent=String(kit.length);
    const groups=[...new Set(kit.map((file)=>file.group))];
    groups.forEach((group)=>{const heading=document.createElement('div');heading.className='file-group';heading.textContent=group;list.append(heading);kit.filter((file)=>file.group===group).forEach((file)=>{const button=document.createElement('button');button.type='button';button.dataset.path=file.path;button.className=`file-item${selectedFile===file.path?' active':''}`;const type=document.createElement('span');type.className='file-icon';type.textContent=file.type;const name=document.createElement('span');name.textContent=file.path;button.append(type,name);button.addEventListener('click',()=>selectKitFile(file.path));list.append(button);});});
    selectKitFile(selectedFile);
  }
  function selectKitFile(path){const file=kit.find((item)=>item.path===path)||kit[0];if(!file)return;selectedFile=file.path;byId('labFilePreview').textContent=file.binary?t('lab.binaryFile',{size:file.size,type:file.type}):String(file.content??'');listActive();}
  function listActive(){byId('labFileList')?.querySelectorAll('.file-item').forEach((button)=>button.classList.toggle('active',button.dataset.path===selectedFile));}
  function downloadAsset(kind,format){
    const asset=kind==='researcher'?researcher:lab;if(!asset)return;
    const slug=asset.id;
    if(format==='glb')downloadBytes(assetToGlb(asset),`${slug}.glb`);
    if(format==='stl')downloadBytes(assetToStl(asset),`${slug}.stl`,'model/stl');
    if(format==='gcode'){const file=kit.find((item)=>item.path===`Printing/${slug}.gcode`);if(file)downloadBytes(new TextEncoder().encode(String(file.content??'')),`${slug}.gcode`,'text/plain');}
    if(format==='obj'){
      const converted=assetToObj(asset);downloadBytes(new TextEncoder().encode(converted.obj.replace('# Sovereign Lab Studio',`# Sovereign Lab Studio\nmtllib ${slug}.mtl`)),`${slug}.obj`,'text/plain');setTimeout(()=>downloadBytes(new TextEncoder().encode(converted.mtl),`${slug}.mtl`,'text/plain'),250);
    }
    notify(t('lab.downloadStarted',{name:slug,format:format.toUpperCase()}));
  }
  function downloadKit(){try{downloadBlob(createZipBlob(kit,'Sovereign_Research_Lab'),'sovereign_research_lab_kit.zip');notify(t('lab.kitDownloaded',{count:kit.length}));}catch(error){status('lab.exportError','error');notify(t('lab.exportError'));}}
  function runPrintCheck(){
    const asset=currentAsset()||researcher,report=analyzePrintability(asset,Math.max(20,Math.min(400,Number(byId('labHeight').value)||150)));
    byId('labPrintStatus').textContent=t(report.status==='pass'?'lab.printPass':'lab.printReview',{open:report.openEdges,nonManifold:report.nonManifoldEdges,parts:report.connectedComponents});
    byId('labPrintStatus').dataset.state=report.status;
    const existing=kit.find((file)=>file.path===`Quality/${asset.id}_print_report.json`);if(existing)existing.content=JSON.stringify(report,null,2);
    notify(t('lab.printDone'));
  }
  function setPromptTab(tab){promptTab=tab;byId('labPrompt').value=prompts[tab];document.querySelectorAll('[data-lab-prompt]').forEach((button)=>{const active=button.dataset.labPrompt===tab;button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;});}
  async function copyPrompt(){try{await navigator.clipboard.writeText(byId('labPrompt').value);notify(t('lab.promptCopied'));}catch(error){notify(t('lab.copyError'));}}
  function project(point){
    const [x,y,z]=point,cosY=Math.cos(rotation.y),sinY=Math.sin(rotation.y),x1=x*cosY-z*sinY,z1=x*sinY+z*cosY,cosX=Math.cos(rotation.x),sinX=Math.sin(rotation.x);
    return [x1,y*cosX-z1*sinX,y*sinX+z1*cosX];
  }
  function draw(now=0){
    const canvas=byId('labCanvas');if(!canvas||!researcher)return;
    const delta=Math.min(.05,(now-lastFrame)/1000||0);lastFrame=now;if(playing)time+=delta;
    const ratio=Math.min(2,window.devicePixelRatio||1),width=canvas.clientWidth||800,height=canvas.clientHeight||480;
    if(canvas.width!==Math.round(width*ratio)||canvas.height!==Math.round(height*ratio)){canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);}
    const ctx=canvas.getContext('2d');if(!ctx)return;ctx.setTransform(ratio,0,0,ratio,0,0);
    const gradient=ctx.createLinearGradient(0,0,0,height);gradient.addColorStop(0,'#151b22');gradient.addColorStop(1,'#0d1116');ctx.fillStyle=gradient;ctx.fillRect(0,0,width,height);
    const assets=view==='combined'?[lab,researcher]:[currentAsset()].filter(Boolean),triangles=[];
    assets.forEach((asset)=>{
      const transforms=asset.kind==='researcher'?animationPose(asset,clip,time):null,merged=mergeAssetGeometry(asset,transforms,asset.kind==='researcher'&&view==='combined'?[0,.12,.6]:[0,0,0]);
      merged.groups.forEach((group)=>{
        const material=asset.materials[group.material]||LAB_MATERIALS.dark,rgb=hexToRgb(material.color).map((value)=>Math.round(value*255));
        for(let index=group.start;index<group.start+group.count;index+=3){
          const ids=merged.indices.slice(index,index+3),points=ids.map((id)=>project(merged.positions.slice(id*3,id*3+3))),normal=merged.normals.slice(ids[0]*3,ids[0]*3+3),light=Math.max(.22,Math.min(1,normal[0]*.25+normal[1]*.7+normal[2]*.4+.42)),glow=material.emissive?Math.min(1.5,1+material.emissive*.15):1;
          triangles.push({points,depth:points.reduce((sum,point)=>sum+point[2],0)/3,color:`rgb(${rgb.map((value)=>Math.min(255,Math.round(value*light*glow))).join(',')})`});
        }
      });
    });
    const scale=Math.min(width,height)/(view==='combined'?8.5:view==='lab'?8:2.6)*zoom,cx=width/2,cy=height*(view==='researcher'?.57:.62);
    triangles.sort((a,b)=>a.depth-b.depth).forEach((triangle)=>{ctx.beginPath();triangle.points.forEach((point,index)=>{const x=cx+point[0]*scale,y=cy-point[1]*scale;if(index)ctx.lineTo(x,y);else ctx.moveTo(x,y);});ctx.closePath();ctx.fillStyle=triangle.color;ctx.fill();ctx.strokeStyle='rgba(16,19,24,.2)';ctx.lineWidth=.45;ctx.stroke();});
    if(skeleton&&view!=='lab')drawSkeleton(ctx,researcher,scale,cx,cy);
    ctx.strokeStyle='#303741';ctx.lineWidth=1;for(let index=-4;index<=4;index+=1){const a=project([index,0,-4]),b=project([index,0,4]),c=project([-4,0,index]),d=project([4,0,index]);ctx.beginPath();ctx.moveTo(cx+a[0]*scale,cy-a[1]*scale);ctx.lineTo(cx+b[0]*scale,cy-b[1]*scale);ctx.moveTo(cx+c[0]*scale,cy-c[1]*scale);ctx.lineTo(cx+d[0]*scale,cy-d[1]*scale);ctx.stroke();}
    frameId=requestAnimationFrame(draw);
  }
  function drawSkeleton(ctx,asset,scale,cx,cy){
    const transforms=animationPose(asset,clip,time);ctx.strokeStyle='#d5f27c';ctx.fillStyle='#ff9d62';ctx.lineWidth=1.5;
    asset.parts.forEach((node)=>{if(!node.parent)return;const parent=transforms.get(node.parent),current=transforms.get(node.name);if(!parent||!current)return;const a=project(parent.position),b=project(current.position);ctx.beginPath();ctx.moveTo(cx+a[0]*scale,cy-a[1]*scale);ctx.lineTo(cx+b[0]*scale,cy-b[1]*scale);ctx.stroke();ctx.beginPath();ctx.arc(cx+b[0]*scale,cy-b[1]*scale,3,0,Math.PI*2);ctx.fill();});
  }
  function bind(){
    byId('labSettingsForm')?.addEventListener('submit',(event)=>{event.preventDefault();rebuild();});
    byId('labView')?.addEventListener('change',(event)=>{view=event.target.value;byId('labClip').disabled=view==='lab';updateStats();});
    byId('labClip')?.addEventListener('change',(event)=>{clip=event.target.value;time=0;});
    byId('labPlayButton')?.addEventListener('click',()=>{playing=!playing;byId('labPlayButton').textContent=t(playing?'lab.pause':'lab.play');});
    byId('labSkeletonButton')?.addEventListener('click',()=>{skeleton=!skeleton;byId('labSkeletonButton').setAttribute('aria-pressed',String(skeleton));byId('labSkeletonButton').textContent=t(skeleton?'lab.hideSkeleton':'lab.skeleton');});
    byId('labResetViewButton')?.addEventListener('click',()=>{rotation={x:-.42,y:.65};zoom=1;});
    byId('labPrintButton')?.addEventListener('click',runPrintCheck);byId('labDownloadKitButton')?.addEventListener('click',downloadKit);byId('labCopyPromptButton')?.addEventListener('click',copyPrompt);
    byId('labEngine')?.addEventListener('change',(event)=>{notify(t('lab.engineSelected',{engine:event.target.selectedOptions[0]?.textContent||event.target.value}));});
    document.querySelectorAll('[data-lab-download]').forEach((button)=>button.addEventListener('click',()=>downloadAsset(button.dataset.labDownload,button.dataset.format)));
    document.querySelectorAll('[data-lab-prompt]').forEach((button)=>button.addEventListener('click',()=>setPromptTab(button.dataset.labPrompt)));
    byId('labPrompt')?.addEventListener('input',(event)=>{prompts[promptTab]=event.target.value;});
    const canvas=byId('labCanvas');if(!canvas)return;
    canvas.addEventListener('pointerdown',(event)=>{drag={x:event.clientX,y:event.clientY};canvas.setPointerCapture(event.pointerId);});
    canvas.addEventListener('pointermove',(event)=>{if(!drag)return;rotation.y+=(event.clientX-drag.x)*.008;rotation.x=Math.max(-1.4,Math.min(1.4,rotation.x+(event.clientY-drag.y)*.008));drag={x:event.clientX,y:event.clientY};});
    canvas.addEventListener('pointerup',()=>{drag=null;});canvas.addEventListener('pointercancel',()=>{drag=null;});
    canvas.addEventListener('wheel',(event)=>{event.preventDefault();zoom=Math.max(.55,Math.min(2.2,zoom*(event.deltaY>0?.92:1.08)));},{passive:false});
    canvas.addEventListener('keydown',(event)=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-'].includes(event.key))return;event.preventDefault();if(event.key==='ArrowLeft')rotation.y-=.12;if(event.key==='ArrowRight')rotation.y+=.12;if(event.key==='ArrowUp')rotation.x-=.12;if(event.key==='ArrowDown')rotation.x+=.12;if(event.key==='+')zoom=Math.min(2.2,zoom*1.1);if(event.key==='-')zoom=Math.max(.55,zoom*.9);});
    window.addEventListener('resize',()=>{clearTimeout(resizeTimer);});
  }
  function init(){researcher=createResearcherAsset();lab=createLabAsset();kit=buildLabKit(researcher,lab,3);renderKit();updateStats();setPromptTab('researcher');bind();cancelAnimationFrame(frameId);frameId=requestAnimationFrame(draw);status('lab.ready');}
  function destroy(){cancelAnimationFrame(frameId);}
  return {init,destroy,rebuild,getFiles:()=>kit,getAssets:()=>[researcher,lab].filter(Boolean),downloadKit};
}
