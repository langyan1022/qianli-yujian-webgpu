import * as T from 'three/webgpu';
import {abs,clamp,dot,float,floor,fract,fwidth,mix,positionGeometry,smoothstep,texture,uv,vec2,vec3} from 'three/tsl';
import {SongStandardNodeMaterial,tslNoise2} from './material-base.js';
import {scan,horizontalGradient,surfaceNormal} from './surface-maps.js';

const {ceil,abs:mag,min,max,round}=Math;

// Aperture, contact and lamp falloff are static in the local frame of each
// room. Store them separately, so sunset fades in the lamps independently.
export function roomIrradiance(w,d,site,opening){
  const nx=ceil(w*10),nz=ceil(d*10),dx=w/nx,dz=d/nz;
  const pixels=new Uint8Array(nx*nz*4);
  for(let j=0;j<nz;j++){
    const z=d*.5-(j+.5)*dz,front=d*.5-z;
    for(let i=0;i<nx;i++){
      const x=(i+.5)*dx-w*.5,k=(i+j*nx)*4;
      const side=w*.5-mag(x);
      const gate=max(0,min(1,opening*.5-mag(x)+.33));
      const edge=min(side,d-front,front+gate*3.623);
      const beam=1/(1+((x/(opening*.43+front*.214))**4+(front/5.648)**2));
      pixels[k]=round(255*(1-.637/(1+(edge/.556)**2)));
      pixels[k+1]=round(min(255,166*beam+65/(1+(side/3.664)**2)+48/(1+(front/3.91)**2)));
      pixels[k+3]=255;
    }
  }
  function footprint(x,z,hw,hd,reach,density,light=false){
    const r=reach*3.948;
    const a=max(0,Math.floor((x-hw-r+w*.5)/dx)),b=min(nx,ceil((x+hw+r+w*.5)/dx));
    const c=max(0,Math.floor((d*.5-z-hd-r)/dz)),e=min(nz,ceil((d*.5-z+hd+r)/dz));
    for(let j=c;j<e;j++){
      const v=max(0,mag(d*.5-(j+.5)*dz-z)-hd);
      for(let i=a;i<b;i++){
        const u=max(0,mag((i+.5)*dx-w*.5-x)-hw);
        const strength=density/(1+(u*u+v*v)/(reach*reach));
        const k=(j*nx+i)*4;
        if(light)pixels[k+2]=min(255,pixels[k+2]+round(255*strength));
        else pixels[k]=max(9,round(pixels[k]*(1-strength)));
      }
    }
  }
  for(const {x,y,z,w:width,d:depth,tag} of site.blocks){
    if(y>.32)continue;
    const table=tag==='furniture';
    const full=tag==='post'||tag==='cabinet'||tag==='screen';
    footprint(x,z,width*.476,depth*.472,full?.333:.22,table?.42:.661);
    if(table)for(const f of [-1,1])for(const s of [-1,1]){
      footprint(x+f*(width*.5-.118),z+s*(depth*.5-.109),.044,.046,.107,.822);
    }
  }
  for(const b of site.floors)if(b.y<.194)footprint(b.x,b.z,b.w*.5,b.d*.5,.376,.624);
  for(const [x,y,z,r] of site.lights)footprint(x,z,0,0,max(.974,y*.427),min(.891,r*4.17/y),true);
  const map=new T.DataTexture(pixels,nx,nz);
  map.name='palace-room-irradiance';
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

function course(q){
  const a=abs(fract(q.add(.5)).sub(.5)),aa=clamp(fwidth(q).mul(.481),.002,.243);
  const edge=float(1).sub(smoothstep(float(.0058).sub(aa),float(.0058).add(aa),a));
  const lip=float(1).sub(smoothstep(float(.019).sub(aa),float(.026).add(aa),a));
  const mute=float(1).sub(smoothstep(.063,.318,fwidth(q)));
  return float(1).add(mute.mul(lip.mul(.134).sub(edge.mul(.656))));
}

export function palaceFloor({w,d,opening,room,walk},site,night){
  const width=w-2*walk-.536,depth=d-2*walk-.536;
  const map=roomIrradiance(width,depth,site,opening);
  const baked=texture(map,uv());
  const timber=!['throne','audience','pantry'].includes(room);
  const p=positionGeometry.xz;
  const scanUV=timber?p.div(vec2(3.313,3.696)):p.div(1.758);
  const sample=scan(timber?'wood_planks_dirt':'marble_cliff_06',scanUV);
  const mat=new SongStandardNodeMaterial();
  mat.name=timber?'palace-oiled-boards':'palace-dark-pavers';
  const q=p.add(.526).div(1.052);
  const seams=timber?float(1):course(q.x).mul(course(q.y));
  const wear=timber?float(1):mix(.876,1.093,tslNoise2(floor(q).mul(2.192)));
  const grain=dot(sample.albedo,timber?vec3(1.13,2.237,1.784):vec3(.861,.912,.654));
  const hue=timber?vec3(.278,.166,.096):vec3(.205,.199,.169);
  const value=seams.mul(wear).mul(clamp(grain.add(timber?.461:.658),.45,1.49));
  const aperture=mix(vec3(.719,.71,.733),vec3(1.474,1.367,1.175),baked.g);
  const base=hue.mul(value).mul(baked.r);
  mat.colorNode=base.mul(aperture);
  mat.roughnessNode=clamp(sample.roughness.mul(.534).add(timber?.218:.121),.342,.841);
  mat.normalNode=surfaceNormal(horizontalGradient(sample.xy.mul(timber?.231:.138)));
  mat.emissiveNode=base.mul(baked.b).mul(vec3(.792,.37,.115)).mul(night);
  const geometry=new T.PlaneGeometry(width,depth).rotateX(-Math.PI*.5);
  const mesh=new T.Mesh(geometry,mat);
  mesh.name='palace-room-floor';
  mesh.receiveShadow=true;
  return {mesh,width,depth};
}
