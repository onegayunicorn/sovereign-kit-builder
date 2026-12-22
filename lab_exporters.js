import { mergeAssetGeometry, localBindOffset, meshMetrics, hexToRgb } from './lab_geometry.js';

function pad(bytes, fill = 0) {
  const output = new Uint8Array(Math.ceil(bytes.length / 4) * 4);
  output.set(bytes); if (fill) output.fill(fill, bytes.length);
  return output;
}

function quaternionFromEuler(rotation) {
  const [rx,ry,rz] = rotation.map((value) => value / 2);
  const cx=Math.cos(rx),sx=Math.sin(rx),cy=Math.cos(ry),sy=Math.sin(ry),cz=Math.cos(rz),sz=Math.sin(rz);
  return [sx*cy*cz-cx*sy*sz,cx*sy*cz+sx*cy*sz,cx*cy*sz-sx*sy*cz,cx*cy*cz+sx*sy*sz];
}

export function assetToGlb(asset) {
  const merged = mergeAssetGeometry(asset);
  const nodes = asset.parts.map((node) => ({ name: node.name, children: [], translation: localBindOffset(asset,node) }));
  const indexByName = new Map(asset.parts.map((node,index) => [node.name,index]));
  asset.parts.forEach((node,index) => { if (node.parent && indexByName.has(node.parent)) nodes[indexByName.get(node.parent)].children.push(index); });
  nodes.forEach((node) => { if (!node.children.length) delete node.children; });
  const rootNodes = asset.parts.map((node,index) => node.parent ? null : index).filter((value) => value !== null);
  const joints = asset.parts.map((_,index) => index);
  const inverseBindMatrices = asset.parts.map((node) => {
    const pivot = node.pivot;
    return [1,0,0,0,0,1,0,0,0,0,1,0,-pivot[0],-pivot[1],-pivot[2],1];
  }).flat();
  const materials = [...new Set(asset.parts.filter((node) => node.mesh).map((node) => node.mesh.material))].map((key) => {
    const style = asset.materials[key] || { color: '#808080' };
    const rgb = hexToRgb(style.color);
    const material = { name: key, pbrMetallicRoughness: { baseColorFactor: [...rgb,1], metallicFactor: style.metallic || 0, roughnessFactor: style.roughness ?? .5 } };
    if (style.emissive) { material.emissiveFactor = rgb.map((value) => Math.min(1,value*style.emissive)); material.extensions = { KHR_materials_emissive_strength: { emissiveStrength: style.emissive } }; }
    return material;
  });
  const materialIndex = new Map(materials.map((material,index) => [material.name,index]));
  const arrays = [];
  let byteOffset = 0;
  const addArray = (array, target) => {
    const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
    const padded = pad(bytes); arrays.push(padded);
    const view = { buffer: 0, byteOffset, byteLength: bytes.byteLength, ...(target ? { target } : {}) };
    byteOffset += padded.length;
    return view;
  };
  const views = [], accessors = [], primitives = [];
  const addAccessor = (array, componentType, type, target, extra = {}) => {
    const viewIndex = views.length; views.push(addArray(array, target));
    const accessorIndex = accessors.length; accessors.push({ bufferView:viewIndex,componentType,count:array.length/(type==='VEC3'?3:type==='VEC2'?2:type==='MAT4'?16:type==='VEC4'?4:1),type,...extra });
    return accessorIndex;
  };
  merged.groups.forEach((group) => {
    const count = group.vertexCount;
    const groupPositions = merged.positions.slice(group.vertexStart*3,(group.vertexStart+count)*3);
    const groupNormals = merged.normals.slice(group.vertexStart*3,(group.vertexStart+count)*3);
    const groupUvs = merged.uvs.slice(group.vertexStart*2,(group.vertexStart+count)*2);
    const jointWeights = new Uint8Array(count*4), weights = new Float32Array(count*4);
    for(let index=0;index<count;index+=1){jointWeights[index*4]=indexByName.get(group.name)||0;weights[index*4]=1;}
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    for(let index=0;index<groupPositions.length;index+=3)for(let axis=0;axis<3;axis+=1){min[axis]=Math.min(min[axis],groupPositions[index+axis]);max[axis]=Math.max(max[axis],groupPositions[index+axis]);}
    const positionAccessor=addAccessor(new Float32Array(groupPositions),5126,'VEC3',34962,{min,max});
    const normalAccessor=addAccessor(new Float32Array(groupNormals),5126,'VEC3',34962);
    const uvAccessor=addAccessor(new Float32Array(groupUvs),5126,'VEC2',34962);
    const jointAccessor=addAccessor(jointWeights,5121,'VEC4');
    const weightAccessor=addAccessor(weights,5126,'VEC4');
    const subset=merged.indices.slice(group.start,group.start+group.count).map((value)=>value-group.vertexStart);
    const indexAccessor=addAccessor(new Uint16Array(subset),5123,'SCALAR',34963);
    primitives.push({attributes:{POSITION:positionAccessor,NORMAL:normalAccessor,TEXCOORD_0:uvAccessor,JOINTS_0:jointAccessor,WEIGHTS_0:weightAccessor},indices:indexAccessor,material:materialIndex.get(group.material)});
  });
  const inverseAccessor=addAccessor(new Float32Array(inverseBindMatrices),5126,'MAT4');
  const skins=[{joints,inverseBindMatrices:inverseAccessor,skeleton:rootNodes[0] ?? 0}];
  const meshNode = { name:`${asset.name}_SkinnedMesh`,mesh:0,skin:0 };
  nodes.push(meshNode);rootNodes.push(nodes.length-1);
  const gltf={asset:{version:'2.0',generator:'Sovereign Lab Studio'},scene:0,scenes:[{nodes:rootNodes}],nodes,meshes:[{name:asset.name,primitives}],materials,skins,bufferViews:views,accessors,buffers:[{byteLength:byteOffset}]};
  if(materials.some((material)=>material.extensions))gltf.extensionsUsed=['KHR_materials_emissive_strength'];
  gltf.animations=createGltfAnimations(asset,{views,accessors,addAccessor});
  gltf.buffers[0].byteLength=byteOffset;
  return packGlb(gltf,arrays);
}

function createGltfAnimations(asset, context) {
  if(asset.kind!=='researcher')return [];
  const clips=['Idle','Walk','Inspect'];
  return clips.map((name)=>{
    const duration=name==='Walk'?1:name==='Inspect'?2:2.5;
    const keyframes=5,times=new Float32Array(Array.from({length:keyframes},(_,index)=>duration*index/(keyframes-1)));
    const timeAccessor=context.addAccessor(times,5126,'SCALAR',undefined,{min:[0],max:[duration]});
    const channels=[],samplers=[];
    const animated=asset.parts.filter((node)=>node.mesh&&node.name!=='Root');
    animated.forEach((node,nodeIndex)=>{
      const values=new Float32Array(keyframes*4);
      for(let frame=0;frame<keyframes;frame+=1){
        const phase=frame/(keyframes-1)*Math.PI*2;
        let rotation=[0,0,0];
        if(name==='Walk'&&/Leg|Arm/.test(node.name))rotation=[Math.sin(phase+(node.name.endsWith('_L')?0:Math.PI))*(/Leg/.test(node.name)?.42:.28),0,0];
        if(name==='Inspect'&&/Arm|Head|Spine/.test(node.name))rotation=[-.25-Math.sin(phase)*.18,0,0];
        if(name==='Idle'&&/Coat|Spine|Head/.test(node.name))rotation=[0,0,Math.sin(phase+nodeIndex)*.025];
        values.set(quaternionFromEuler(rotation),frame*4);
      }
      const accessor=context.addAccessor(values,5126,'VEC4',undefined,{count:keyframes});
      samplers.push({input:timeAccessor,output:accessor,interpolation:'LINEAR'});
      channels.push({sampler:samplers.length-1,target:{node:asset.parts.indexOf(node),path:'rotation'}});
    });
    return {name,samplers,channels};
  });
}

function packGlb(gltf,arrays) {
  const json=pad(new TextEncoder().encode(JSON.stringify(gltf)),0x20);
  const binary=pad(new Uint8Array(arrays.reduce((sum,array)=>sum+array.length,0)));
  let offset=0;arrays.forEach((array)=>{binary.set(array,offset);offset+=array.length;});
  const total=12+8+json.length+8+binary.length,output=new Uint8Array(total),view=new DataView(output.buffer);
  view.setUint32(0,0x46546c67,true);view.setUint32(4,2,true);view.setUint32(8,total,true);
  view.setUint32(12,json.length,true);view.setUint32(16,0x4e4f534a,true);output.set(json,20);
  const binHeader=20+json.length;view.setUint32(binHeader,binary.length,true);view.setUint32(binHeader+4,0x004e4942,true);output.set(binary,binHeader+8);
  return output;
}

export function assetToObj(asset) {
  const merged=mergeAssetGeometry(asset),lines=[`# ${asset.name}`,'# Sovereign Lab Studio · metres · Y-up'];
  for(let index=0;index<merged.positions.length;index+=3)lines.push(`v ${merged.positions.slice(index,index+3).map((value)=>value.toFixed(5)).join(' ')}`);
  for(let index=0;index<merged.normals.length;index+=3)lines.push(`vn ${merged.normals.slice(index,index+3).map((value)=>value.toFixed(5)).join(' ')}`);
  for(let index=0;index<merged.uvs.length;index+=2)lines.push(`vt ${merged.uvs.slice(index,index+2).map((value)=>value.toFixed(5)).join(' ')}`);
  merged.groups.forEach((group)=>{
    lines.push(`o ${group.name}`,`usemtl ${group.material}`);
    for(let index=group.start;index<group.start+group.count;index+=3){
      const vertices=[merged.indices[index],merged.indices[index+1],merged.indices[index+2]].map((value)=>value+1);
      lines.push(`f ${vertices.map((value)=>`${value}/${value}/${value}`).join(' ')}`);
    }
  });
  const materials=[...new Set(merged.groups.map((group)=>group.material))].map((key)=>{
    const style=asset.materials[key]||{color:'#808080'},rgb=hexToRgb(style.color);
    return `newmtl ${key}\nKd ${rgb.map((value)=>value.toFixed(4)).join(' ')}\nKs ${(style.metallic||0).toFixed(3)} ${(style.metallic||0).toFixed(3)} ${(style.metallic||0).toFixed(3)}\nNs ${Math.round((1-(style.roughness??.5))*900)}`;
  });
  return {obj:`${lines.join('\n')}\n`,mtl:`# Sovereign Lab materials\n${materials.join('\n\n')}\n`};
}

export function assetToStl(asset,scale=1000) {
  const merged=mergeAssetGeometry(asset),triangleCount=merged.indices.length/3;
  const output=new Uint8Array(84+triangleCount*50),view=new DataView(output.buffer);
  new TextEncoder().encodeInto(`Sovereign ${asset.name} · millimetres`.slice(0,80),output);
  view.setUint32(80,triangleCount,true);
  merged.indices.forEach((_,index)=>{
    if(index%3)return;
    const triangle=index/3,offset=84+triangle*50;
    const points=[0,1,2].map((corner)=>merged.indices[index+corner]*3);
    const a=points.map((start)=>merged.positions.slice(start,start+3));
    const u=a[1].map((value,axis)=>value-a[0][axis]),v=a[2].map((value,axis)=>value-a[0][axis]);
    let normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const length=Math.hypot(...normal)||1;normal=normal.map((value)=>value/length);
    normal.forEach((value,axis)=>view.setFloat32(offset+axis*4,value,true));
    a.flat().forEach((value,axis)=>view.setFloat32(offset+12+axis*4,value*scale,true));
    view.setUint16(offset+48,0,true);
  });
  return output;
}

export function analyzePrintability(asset,targetHeightMm=150) {
  const metrics=meshMetrics(mergeAssetGeometry(asset));
  const height=metrics.dimensions[1],scale=height>0?targetHeightMm/height:1;
  const merged=mergeAssetGeometry(asset),edges=new Map(),welded=new Map();
  const indices=merged.indices.map((vertex)=>{
    const start=vertex*3,key=merged.positions.slice(start,start+3).map((value)=>value.toFixed(5)).join(':');
    if(!welded.has(key))welded.set(key,welded.size);
    return welded.get(key);
  });
  for(let index=0;index<indices.length;index+=3){
    const triangle=[indices[index],indices[index+1],indices[index+2]];
    for(let corner=0;corner<3;corner+=1){
      const a=triangle[corner],b=triangle[(corner+1)%3],key=[a,b].sort((x,y)=>x-y).join(':');
      edges.set(key,(edges.get(key)||0)+1);
    }
  }
  const openEdges=[...edges.values()].filter((count)=>count===1).length;
  const nonManifold=[...edges.values()].filter((count)=>count>2).length;
  const meshParts=asset.parts.filter((node)=>node.mesh).length;
  const parent=new Map([...welded.values()].map((value)=>[value,value]));
  const find=(value)=>{let root=value;while(parent.get(root)!==root)root=parent.get(root);while(parent.get(value)!==value){const next=parent.get(value);parent.set(value,root);value=next;}return root;};
  const union=(a,b)=>{const rootA=find(a),rootB=find(b);if(rootA!==rootB)parent.set(rootA,rootB);};
  for(let index=0;index<indices.length;index+=3){union(indices[index],indices[index+1]);union(indices[index+1],indices[index+2]);}
  const connectedComponents=new Set([...welded.values()].map(find)).size;
  const issues=[];
  if(openEdges)issues.push('open_edges');if(nonManifold)issues.push('non_manifold_edges');
  if(connectedComponents>1)issues.push('disconnected_parts');
  return {status:issues.length?'review':'pass',openEdges,nonManifoldEdges:nonManifold,meshParts,connectedComponents,targetHeightMm,dimensionsMm:metrics.dimensions.map((value)=>Number((value*scale).toFixed(2))),issues,sliced:false,note:'Topology preflight only. Supports, wall thickness, slicing, and printer validation still require a slicer.'};
}

export function animationPose(asset,clip,time) {
  const transforms=new Map();
  asset.parts.forEach((node)=>{
    let rotation=[0,0,0],localPosition=localBindOffset(asset,node);
    const phase=time/(clip==='Walk'?1:clip==='Inspect'?2:2.5)*Math.PI*2;
    if(clip==='Walk'&&/Leg|Arm/.test(node.name))rotation=[Math.sin(phase+(node.name.endsWith('_L')?0:Math.PI))*(/Leg/.test(node.name)?.42:.28),0,0];
    if(clip==='Inspect'&&/Arm|Head|Spine/.test(node.name))rotation=[-.25-Math.sin(phase)*.18,0,0];
    if(clip==='Idle'&&/Coat|Spine|Head/.test(node.name))rotation=[0,0,Math.sin(phase)*.025];
    if(clip==='Walk'&&node.name==='Hips')localPosition=[localPosition[0],localPosition[1]+Math.sin(phase*2)*.025,localPosition[2]];
    const parent=node.parent?transforms.get(node.parent):null;
    const parentRotation=parent?.rotation||[0,0,0];
    const offset=rotateVector(localPosition,parentRotation);
    const parentPosition=parent?.position||[0,0,0];
    const position=node.parent?parentPosition.map((value,axis)=>value+offset[axis]):[...localPosition];
    transforms.set(node.name,{position,rotation:rotation.map((value,axis)=>value+parentRotation[axis])});
  });
  return transforms;
}

function rotateVector(point,rotation){
  let [x,y,z]=point;const [rx,ry,rz]=rotation;
  let cos=Math.cos(rx),sin=Math.sin(rx);[y,z]=[y*cos-z*sin,y*sin+z*cos];
  cos=Math.cos(ry);sin=Math.sin(ry);[x,z]=[x*cos+z*sin,-x*sin+z*cos];
  cos=Math.cos(rz);sin=Math.sin(rz);[x,y]=[x*cos-y*sin,x*sin+y*cos];
  return [x,y,z];
}
