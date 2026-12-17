// One physical surface set shared by all six coaches. Indices in the raw
// arrays follow glTF's top-left UV origin. The two source maps are the CC0
// game materials listed in public/assets/surfaces/SOURCE.md.
import {createRequire} from 'node:module';
import {join} from 'node:path';
const sharp=createRequire(import.meta.url)('sharp');

export async function bakeCoachSurfaces(dir) {
  const N=1024,W=2*N;
  const [boards,boardNR,hessian,weaveNR]=await Promise.all(
    ['wood_planks_dirt','hessian_380'].flatMap(id=>['','-nr'].map(tag=>
      sharp('public/assets/surfaces/'+id+tag+'.webp').removeAlpha()
        .resize(N,N).raw().toBuffer())));
  const base=Buffer.alloc(W*W*3),normal=Buffer.alloc(W*W*3),arm=Buffer.alloc(W*W*3);
  const {abs,round,sin,cos,PI,sqrt,min,max}=Math;
  const sat=t=>round(max(0,min(255,t)));
  function set(k,value,r,g,n,rough,metal){
    base[k]=sat(value);base[k+1]=sat(value*.987);base[k+2]=sat(value*.961);
    const a=n*r,b=n*g;
    normal[k]=sat(128+a);normal[k+1]=sat(128-b);
    normal[k+2]=sat(128+sqrt(max(0,127*127-a*a-b*b)));
    arm[k]=255;arm[k+1]=sat(rough);arm[k+2]=sat(metal);
  }
  let seed=2371;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5;
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const p=(y*N+x)*3,t=(y*W+x)*3;
    const grain=boards[p]-114,r=boardNR[p]-128,g=boardNR[p+1]-128;
    const variation=boardNR[p+2]-149;
    const linen=hessian[p]-173,dx=weaveNR[p]-128,dy=weaveNR[p+1]-128;
    const mottled=sin(y/52+x/31)+sin(x/23-y/41)+cos(y/16+cos(x/19));
    set(t,193+1.21*grain,r,g,.92,184+.61*variation,0);
    if(y<N*.775){
      set(t+N*3,213+.59*grain+4*mottled,r,g,.42,108+.38*variation-.42*grain,3);
    }else{
      const fleck=35*rnd()+mottled*9;
      set(t+N*3,204+fleck+grain*.14,18*rnd(),17*rnd(),.82,103+fleck,198+fleck);
    }
    set(t+W*N*3,201+1.31*linen,dx,dy,.775,212+.46*(weaveNR[p+2]-182),0);

    // A woven repeat of lozenges, four-petalled flowers and seed dots.
    const u=abs((x/128)%1-.5),v=abs((y/128)%1-.5);
    const radius=sqrt(u*u+v*v);
    const rim=abs(u+v-.445)<.019||abs(u+v-.38)<.009;
    const petal=radius<.109+.076*abs(cos(4*Math.atan2(v,u)));
    const highlight=rim||abs(radius-.045)<.012||radius<.017||abs(u-.25)+abs(v-.25)<.056;
    const sheen=sin(PI*x/2+3*y)*6;
    set(t+(W*N+N)*3,(highlight?246:petal?213:177)+sheen+linen*.77,
      dx,dy,.48,highlight?112:168,.7+(highlight?58:0));
  }
  await Promise.all([['coach-grain',base,2048,94],['coach-normal',normal,1024,94],['coach-arm',arm,1024,92]]
    .map(([id,data,size,quality])=>sharp(data,{raw:{width:W,height:W,channels:3}})
      .resize(size,size).webp({quality,effort:5,smartSubsample:true}).toFile(join(dir,id+'.webp'))));
}
