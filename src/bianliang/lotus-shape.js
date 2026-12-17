import * as THREE from 'three/webgpu';

const {sin, cos, PI, pow, abs, max} = Math;
const TAU = PI * 2;

// Geometry in metres. Both levels share the same waterline, silhouette,
// flower axis and folded edge. A leaf and its petiole turn as one unit.
export function lotusShape(type, detailed) {
  const positions=[], colors=[], indices=[];
  const base=new THREE.Color(), tone=new THREE.Color();
  const point=(x,y,z,c,k=1)=>{
    positions.push(x,y,z);
    colors.push(c.r*k,c.g*k,c.b*k);
    return colors.length/3-1;
  };
  function polar(a,r,y,c,k=1,s=0) {
    return point(r*cos(a)-s*sin(a),y,-r*sin(a)-s*cos(a),c,k);
  }
  function strip(rows, columns, fn){
    const first=positions.length/3;
    for(let i=0;i<=rows;i++) for(let j=0;j<=columns;j++) {
      fn(i/rows,j/columns,j);
      if(i && j){
        const n=first+i*(columns+1)+j, k=n-columns-1;
        indices.push(k-1,n-1,n,k-1,n,k);
      }
    }
  }
  function stalk(h,lean) {
    base.setHex(0x53734a);
    strip(detailed?3:1,detailed?6:3,(u,v)=>{
      const r=.0095-.002*u;
      point(lean*u*u+r*cos(v*TAU),-.091+u*(h+.091),r*sin(v*TAU),base,.58+.42*u);
    });
  }
  if(type==='leaf'||type==='cup'){
    const up=type==='cup';
    const h=up?.163:.039;
    if(detailed||up)stalk(h,0);
    const cols=detailed?80:12;
    const dark=new THREE.Color(up?0x528055:0x3f7052);
    const edge=new THREE.Color(up?0x93ac56:0x799a49);
    const stem=new THREE.Color(0x8fa95b);
    const middle=point(0,h,0,stem);
    const fold=(a,r)=>{
      const f=sin(a*3-.79)*.038+sin(6*a+.5)*.027+cos(9*a-.94)*.009;
      const tip=r*r*(up?.196:.034);
      return h+tip + (up?.098:.017)*r*cos(a-1.12) + r*r*f*(up?1.53:.54);
    };
    // Pack samples along each vein. A ridge in the leaf surface keeps
    // the vein attached while the wind deforms the blade.
    strip(detailed?5:1,cols,(u,t,j)=>{
      const r=.028+u*.972;
      const phase=j%5;
      const a0=detailed?(Math.floor(j/5)+[0,.032,.29,.71,.968][phase])*TAU/16:t*TAU;
      const vein=detailed&&phase===0;
      const edgeDist=.355*r*(1+.024*sin(7*a0-.3)-.028*sin(a0*3+1.2)
        -.071*pow(max(0,cos(a0)),26)+.012*cos(16*a0));
      const a=a0+sin(a0*4+.72)*u*.053;
      const y=fold(a,r)+.009*r*r*cos(16*a0)-.007*r*r*cos(10*a0-.91)+(vein?.00126:0);
      base.copy(dark).lerp(edge,.17+.12*sin(a0*5+.3)+pow(r,4)*.47)
        .lerp(stem,vein?.91*(1-r*.63):.16*(1-u));
      polar(a,edgeDist,y,base,.9+.068*cos(3*a0+u)+.035*sin(21*a0+.52));
      if(!u&&j)indices.push(middle,middle+j,middle+j+1);
    });
  }else{
    const bud=type==='bud', h=bud?.392:.296;
    const lean=bud?.031:.017;
    stalk(h+.008,lean);
    const start=positions.length;
    const cream=new THREE.Color(0xffefd6);
    const flush=new THREE.Color(0xffa8b7);
    const crimson=new THREE.Color(0xd94870);
    const tiers=bud?[[6,.032,.145,.032],[5,.026,.158,.023]]:
      (detailed?[[9,.156,.067,.054],[8,.113,.112,.054],[6,.072,.119,.042]]:
        [[7,.156,.073,.073],[6,.083,.131,.058]]);
    for(let l=0;l<tiers.length;l++){
      const [count,span,rise,width]=tiers[l];
      for(let k=0;k<count;k++){
        const a=(k+.51*l)*TAU/count+.071*sin(k+l);
        const H=rise*(1+.139*sin(k*7.21+l));
        strip(detailed?9:2,detailed?6:2,(u,v)=>{
          const side=v*2-1;
          const w=width*(.032+.968*pow(max(0,sin(u*PI)),.68));
          const center=.008+span*(bud?sin(u*PI)+.106*u:sin(u*1.383));
          const curl=side*side*w*.34;
          const angle=a+.103*u*sin(a*4+l)+side*.051*u;
          const turn=.008*sin(a*2+l)*u+.012*sin(u*PI)*sin(a);
          const y=h+H*(.37*u+.63*u*u)+.006*l+turn;
          const blush=pow(u,1.71)*.91+abs(side)*.06;
          base.copy(cream).lerp(flush,blush).lerp(crimson,pow(u,4)*.661);
          if(bud&&l===0)base.lerp(tone.setHex(0x799450),.82*(1-u)*(1-u));
          polar(angle,center-curl*1.2,y+curl*.843,base,.72+.282*u+.026*l,side*w);
        });
      }
    }
    if(detailed&&!bud){
      const gold=new THREE.Color(0xffc13d);
      const top=new THREE.Color(0xefe073);
      strip(3,13,(u,v)=>{
        const r=u===1?.0001:.018+.019*u;
        polar(TAU*v,r,h+.026+.062*u,base.copy(gold).lerp(top,u));
      });
      for(let i=0;i<26;i++){
        const a=i*TAU/26;
        strip(2,1,(u,v)=>{
          polar(a,.027+u*.027,h+.034+(.058+.017*sin(i*3.29))*u,gold,.78+.39*u,(v-.5)*.0057);
        });
      }
    }
    for(let i=start;i<positions.length;i+=3)positions[i]+=lean;
  }
  const geo=new THREE.BufferGeometry();
  geo.name='lotus-'+type+(detailed?'-close':'-distant');
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}
