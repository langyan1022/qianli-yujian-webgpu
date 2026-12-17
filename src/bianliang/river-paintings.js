import * as T from 'three/webgpu';
import {surfaceMap} from '../tsl/surface-maps.js';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {half,signs,ink,gum,brass,CLOTH,METAL} from '../world/landmark-joinery.js';
import {pageW,pageH,catalogue} from './river-prints.js';
import {hall} from './panlou-plan.js';

const rod=new T.CylinderGeometry(1,1,1,20);
const mounts=[0x61513b,0x694434,0x4f614e,0x665444];
const groups={
  pan:[['1963.588',-6.443,2.825],['1964.155',6.275,2.114]],
  peach:[['1933.220',-6.329,6.853],['1985.367',6.226,3.064],
    ['1976.90',-7.137,1.774,true],['1966.115',-4.3,1.179,true]],
  tune:[['1987.37',-6.347,1.994],['1997.90',6.344,1.94],
    ['1978.68',7.047,2.714,true]],
};

export function riverPaintings(light){
  let silk;
  function material(){
    if(silk)return silk;
    silk=new SongStandardNodeMaterial({roughness:.926});
    silk.name='river-paintings';
    if(typeof document!=='undefined')silk.map=surfaceMap('panlou-silk',false);
    light?.light(silk,{shade:.201,spill:1.429});
    return silk;
  }
  return (m,site)=>{
    const {box,strut,part}=m;
    const pos=[],uv=[],index=[];
    for(const [i,[id,x,max,down]] of groups[site.id].entries()){
      const image=catalogue[id],level=down?hall.low:hall.high;
      const w=Math.min(max,2.605*image.ratio),h=w/image.ratio;
      const z=down?-5.051:-4.284,y=level+2.138;
      const start=pos.length/3;
      for(const v of [0,1])for(const u of [0,1]){
        pos.push(x+(u-.5)*w,y+(v-.5)*h,z+.048);
        uv.push((image.left+.5+u*(image.width-1))/pageW,1-(image.top+.5+(1-v)*(image.height-1))/pageH);
      }
      index.push(start,start+1,start+2,start+2,start+1,start+3);
      box(mounts[i],x,y,z,w+.257,h+.548,.057,CLOTH);
      box(0xb29863,x,y,z+.024,w+.043,h+.054,.031,CLOTH);
      for(const s of signs){
        const v=y+s*(h*.5+.263);
        part(rod,gum,x,v,z,.048,w+.436,.048,0,0,half);
        for(const f of signs){
          part(rod,brass,x+f*(w*.5+.237),v,z,.054,.073,.054,0,0,half,METAL);
          part(rod,ink,x+f*(w*.5+.298),v,z,.044,.051,.044,0,0,half);
        }
        box(brass,x,y+s*(h*.5+.142),z+.031,w+.217,.021,.011,METAL);
        strut([x+s*(w*.5+.083),y+h*.5+.29,z],[x,level+4.018,z-.072],.018,.017,ink);
      }
      box(gum,x,level+4.018,z-.127,.083,.084,.367);
      part(rod,brass,x,level+4.031,z+.031,.036,.088,.036,half,0,0,METAL);
      m.solid(x,y-h*.5-.316,z,w+.535,h+.632,.139,'panlou-painting');
    }
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geom.setIndex(index);
    geom.computeVertexNormals();
    return root=>{
      const panel=new T.Mesh(geom,material());
      panel.name='river-ink-'+site.id;
      panel.receiveShadow=true;
      panel.userData.roomPiece=true;
      root.add(panel);
    };
  };
}
