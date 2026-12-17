import * as T from 'three/webgpu';

// Keep the face, neck and hairline of the official in the original skin.
// The everyday hat, embroidered badge and walking limbs share its one
// indexed mesh. The city uses that mesh untouched; only this seat gets a cut.
export function royalPortrait(mesh){
  const geo=mesh.geometry;
  const {position,uv}=geo.attributes;
  const visible=i=>{
    const y=position.getY(i);
    if(y>1.648||y<1.391||uv.getX(i)>=.5||uv.getY(i)<.5)return false;
    const x=Math.abs(position.getX(i)),z=position.getZ(i);
    // The old high collar includes flecks on both sides just below the ears.
    if((y<1.469&&(z<.081||x>.053))||(y<1.502&&(z<.045||x>.062)))return false;
    if((y<1.531&&z<.03)||(y<1.553&&z<.01))return false;
    return !(y>1.565&&x>.095&&z>.046&&z<.085);
  };
  const source=geo.index.array,faces=[];
  for(let i=0;i<source.length;i+=3){
    const a=source[i],b=source[i+1],c=source[i+2];
    if(visible(a)&&visible(b)&&visible(c))faces.push(a,b,c);
  }
  const cut=geo.clone();
  cut.setIndex(faces);
  return cut;
}

// The crowd skins are shared with pedestrians. Never edit the source buffers.
// Draco splits some edges at a UV seam, so both copies of a hem vertex must
// use the same weights even if they came from different panels.
export function fitCourtRobe(mesh,seated){
  const skeleton=mesh.skeleton;
  const joint=name=>skeleton.bones.findIndex(b=>b.name.replace(/[._]/g,'')===name);
  const pelvis=joint('pelvis');
  const legs=['thighL','thighR','calfL','calfR'].map(joint);
  if(pelvis<0||legs.includes(-1))return mesh.geometry;
  const geo=mesh.geometry.clone();
  const {position,skinIndex,skinWeight}=geo.attributes;
  const cuffs=seated?[joint('forearmR'),joint('forearmL')]:null;
  const smooth=T.MathUtils.smoothstep;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    if(y>.949)continue;
    if(seated){
      // A long hanging sleeve and the lap share vertices around the hip.
      // Use continuous weights across the cloth here, then restore the
      // original fingers and upper arm as the fabric reaches the cuff.
      const cuff=cuffs[+(x>0)];
      const edge=Math.abs(x);
      const hang=cuff<0?0:smooth(edge,.192,.337)*smooth(y,.416,.863);
      const keep=Math.max(smooth(y,.813,.949),smooth(edge,.354,.401)*smooth(y,.694,.803));
      if(keep===1)continue;
      // One continuous fold from the waist, over both knees and down to
      // the boots. The lap follows the pelvis during the breathing cycle.
      const fold=smooth(y,.126,.876),apron=1-smooth(y,.409,.84);
      const under=1-smooth(y,.746,.933);
      const boot=1-smooth(y,.055,.158),rest=(1-hang)*(1-keep);
      position.setXYZ(i,x*(1-.318*(under-boot)*rest),y+.391*(1-fold)*rest,
        z*(1-.344*(under-boot)*rest)+.441*apron*rest);
      if(keep===0){
        skinIndex.setXYZW(i,pelvis,Math.max(0,cuff),0,0);
        skinWeight.setXYZW(i,rest,hang,0,0);
      }else{
        const weights=new Map([[pelvis,rest],[cuff,hang*(1-keep)]]);
        for(let k=0;k<4;k++){
          const bone=skinIndex.getComponent(i,k);
          weights.set(bone,(weights.get(bone)||0)+skinWeight.getComponent(i,k)*keep);
        }
        const sorted=[...weights].filter(([bone])=>bone>=0).sort((a,b)=>b[1]-a[1]).slice(0,4);
        const sum=sorted.reduce((s,v)=>s+v[1],0);
        for(let k=0;k<4;k++){
          skinIndex.setComponent(i,k,sorted[k]?.[0]??0);
          skinWeight.setComponent(i,k,(sorted[k]?.[1]??0)/sum);
        }
      }
    }else if(y>.318&&y<.724){
      let leg=0;
      for(let k=0;k<4;k++){
        const j=skinIndex.getComponent(i,k);
        if(legs.includes(j)||j===pelvis)leg+=skinWeight.getComponent(i,k);
      }
      if(leg<=.96)continue;
      const inner=1-smooth(Math.abs(x),.009,.088);
      if(inner===0)continue;
      const left=smooth(x,-.089,.089);
      const knee=smooth(y,.357,.617);
      const t=inner*smooth(y,.318,.42)*(1-smooth(y,.602,.724));
      const weights=[left*knee,(1-left)*knee,left*(1-knee),(1-left)*(1-knee)];
      for(let j=0;j<4;j++){
        let original=0;
        for(let k=0;k<4;k++)if(skinIndex.getComponent(i,k)===legs[j])original+=skinWeight.getComponent(i,k);
        weights[j]=T.MathUtils.lerp(original,weights[j],t);
      }
      const total=weights[0]+weights[1]+weights[2]+weights[3];
      if(total<.79)continue;
      skinIndex.setXYZW(i,...legs);
      skinWeight.setXYZW(i,...weights.map(w=>w/total));
    }
  }
  geo.computeBoundingSphere();
  return geo;
}
