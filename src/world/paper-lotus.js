import * as THREE from 'three/webgpu';

// Fold each petal along its midrib. Warm transmitted light bleeds out
// through the overlaps, the rim picks up the darker dye of the paper.
export function paperLotus(close){
  const xyz=[],colors=[],index=[];
  function patch(w,h,sample){
    let n=xyz.length/3;
    for(let j=0;j<=h;j++)for(let i=0;i<=w;i++,n++){
      const [x,y,z,r,g,b]=sample(i/w,j/h);
      xyz.push(x,y,z);
      colors.push(r,g,b);
      if(i&&j)index.push(n-w-2,n-w-1,n,n-w-2,n,n-1);
    }
  }
  const tau=Math.PI*2;
  function lathe(rows,segments){
    patch(segments,rows.length-1,(u,v)=>{
      const [r,y,red,green,blue,lean=0]=rows[Math.round(v*(rows.length-1))];
      return [r*Math.cos(u*tau)+lean,y,r*Math.sin(u*tau),red,green,blue];
    });
  }
  // Floats on a sealed, shallow reed dish. Leave a little draft for ripples.
  lathe([[0,-.054,.13,.034,.016],[.124,-.039,.226,.025,.019],
    [.16,.028,.42,.053,.016],[.144,.039,1.13,.356,.046],[.052,.032,1,.24,.031]],close?18:8);
  for(const inner of [false,true]){
    const count=close?(inner?7:10):(inner?4:6);
    for(let i=0;i<count;i++){
      const angle=(i+(inner?.48:0))*tau/count;
      const cr=Math.cos(angle),sr=Math.sin(angle);
      const bend=Math.sin(angle*3+.68);
      patch(close?6:2,close?5:2,(u,v)=>{
        const w=u*2-1,s=Math.sin(Math.PI*v),a=Math.abs(w);
        const rad=(inner?.042:.096)+v*(inner?.089:.163)+s*(inner?.034:.012);
        const width=(inner?.078:.095)*(.116+.385*(1-v)+.638*s);
        const dr=rad-(inner?.021:.032)*w*w*s+.005*(1-a)*s;
        const along=width*w+.016*v*s;
        const y=.022+v*(inner?.174:.113)+.029*s+w*w*s*.016+v*v*.016*bend+.008*w*s;
        const value=(inner?1.3:1)*(.943-.19*a+.155*(1-a)**5)*(1+.162*bend);
        const base=(1-v)**(inner?.75:1.44);
        return [cr*dr-sr*along,y,sr*dr+cr*along,
          value*(.873+base*.765),value*(.049+.53*base+.021*a),value*(.048+base*.058+.045*v)];
      });
    }
  }
  if(close){
    // Candle cup, wax and a charred wick underneath the teardrop.
    lathe([[.037,.031,.86,.257,.034],[.047,.105,1.25,.728,.19],
      [.043,.114,2,1.48,.671],[.005,.111,1.68,.864,.34],[.003,.135,.14,.056,.01]],10);
  }
  lathe([[.007,.118,1.8,.44,.08],[.031,.149,4.42,2.48,.657],
    [.023,.19,5.3,4.81,1.53,.006],[.011,.223,4.81,2.94,.791,.015],
    [.001,.257,2.74,.848,.083,.009]],close?10:5);
  const shape=new THREE.BufferGeometry();
  shape.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  shape.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  shape.setIndex(index);
  return shape;
}
