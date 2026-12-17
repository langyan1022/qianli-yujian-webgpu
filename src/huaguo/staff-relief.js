import * as T from 'three/webgpu';
import {attribute, mix, vec2, vec3, positionWorld, abs, smoothstep} from 'three/tsl';
import {tslNoise2} from '../tsl/material-base.js';
import {needle} from './survey.js';
import glyphs from './staff-glyphs.json' with {type:'json'};

// The source engravings contain absolute M, L, C, Z only. Work in metres
// before beveling, so the small components keep the same cast edge detail.
function character(c,x,y,w,h){
  const shape=new T.ShapePath();
  const path=glyphs[c].match(/[MLCZ]|-?\d+/g);
  let i=0;
  const u=()=>x+(Number(path[i++])-500)*w;
  const v=()=>y-(Number(path[i++])+380)*h;
  while(i<path.length){
    switch(path[i++]){
      case 'M':shape.moveTo(u(),v());break;
      case 'L':shape.lineTo(u(),v());break;
      case 'C':shape.bezierCurveTo(u(),v(),u(),v(),u(),v());break;
      case 'Z':shape.currentPath.closePath();break;
      default:throw new Error('Unexpected contour in '+c);
    }
  }
  return shape.toShapes();
}

function lettering(line,size,pitch){
  const shapes=[];
  for(let i=0;i<line.length;i++){
    const y=((line.length-1)*.5-i)*pitch;
    function add(c,x,cy,wide,tall){
      shapes.push(...character(c,size*x,y+size*cy,size*wide/760,size*tall/760));
    }
    // Combine the radicals in the same hand as the other seal characters.
    switch(line[i]){
      case '箍':
        add('竹',0,.338,1.264,.297);
        add('手',-.276,-.164,.816,.603);
        add('帀',.168,-.167,.864,.619);
        break;
      case '棒':
        add('木',-.256,0,.766,.91);
        add('奉',.189,0,.842,.991);
        break;
      case '一':add('一',0,0,.827,.646);break;
      default:add(line[i],0,0,1.189,.978);
    }
  }
  return shapes;
}

// A chord across the width of a character would sink into the iron. Split
// long triangles in the circumferential direction before bending the casting.
function bend(geo,angle,depth,points,inlay){
  const pos=geo.attributes.position;
  const write=v=>{
    const a=angle+v.x/needle.r;
    const d=needle.r+v.z-.035;
    points.push(d*Math.sin(a),v.y+(needle.cap-needle.foot)*.5,d*Math.cos(a));
    inlay.push(T.MathUtils.smoothstep(v.z,.018,depth+.004));
  };
  function face(a,b,c){
    const ab=Math.abs(a.x-b.x),bc=Math.abs(b.x-c.x),ca=Math.abs(c.x-a.x);
    if(Math.max(ab,bc,ca)<.267){write(a);write(b);write(c);return;}
    if(bc>ab&&bc>=ca)return face(b,c,a);
    if(ca>ab&&ca>bc)return face(c,a,b);
    const m=a.clone().lerp(b,.5);
    face(a,m,c);face(m,b,c);
  }
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  for(let i=0;i<pos.count;i+=3)face(a.fromBufferAttribute(pos,i),
    b.fromBufferAttribute(pos,i+1),c.fromBufferAttribute(pos,i+2));
}

export function staffRelief(angle){
  const points=[],inlay=[];
  for(const [text,yaw,height,pitch,depth,bevel] of [
    ['如意金箍棒',angle,3.524,4.123,.187,.024],
    ['重一萬三千五百斤',angle+Math.PI,1.918,2.342,.132,.017],
  ]){
    const shape=lettering(text,height,pitch);
    const geo=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSegments:2,
      bevelThickness:bevel,bevelSize:bevel*.77,steps:1,curveSegments:3});
    bend(geo,yaw,depth,points,inlay);
    geo.dispose();
  }
  const carving=new T.BufferGeometry();
  carving.setAttribute('position',new T.Float32BufferAttribute(points,3));
  carving.setAttribute('gilt',new T.Float32BufferAttribute(inlay,1));
  carving.computeVertexNormals();
  carving.computeBoundingBox();
  return carving;
}

export function foundryMark(root,angle,echo,wave){
  const mat=new T.MeshStandardNodeMaterial();
  mat.name='huaguo-gilt-inscription';
  const gold=attribute('gilt','float');
  const p=positionWorld;
  const grain=tslNoise2(vec2(p.x.sub(p.z).mul(18.61),p.y.mul(23.74)));
  const warm=mix(vec3(.481,.201,.028),vec3(1.0,.764,.311),grain);
  mat.colorNode=mix(vec3(.127,.041,.012),warm,gold);
  mat.metalnessNode=gold.mul(.214).add(.529);
  mat.roughnessNode=grain.mul(.198).add(.283);
  const pulse=smoothstep(0,7.4,abs(p.y.sub(needle.foot).sub(wave))).oneMinus();
  mat.emissiveNode=warm.mul(gold).mul(echo.mul(pulse.mul(1.673).add(.206)).add(.481));
  const mesh=new T.Mesh(staffRelief(angle),mat);
  mesh.name='huaguo-needle-inscription';
  mesh.receiveShadow=mesh.castShadow=true;
  root.add(mesh);
}
