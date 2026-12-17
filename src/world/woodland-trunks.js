// The baked forest is loaded after the simulation has already captured
// its collider list. Register one stable grid, then fill it with the
// actual stems, never the short bushes. Units match branches.glb.
const stems=[
  [-.014,-.047,.078,.56], // group of neighbouring trunks
  [.003,0,.015,.814],
  [.004,.003,.017,.75],
  [.015,-.002,.029,.676],
];
const {PI,sin,cos,min,max,floor}=Math;

export function woodlandTrunks(){
  const cells=new Map();
  const collider={type:'trunkGrid',cell:32,cells,count:0};
  function mount(index){
    cells.clear();
    collider.count=0;
    const {data}=index,edge=new Map();
    // The index uses 64 m cells. Each collision bucket belongs to one
    // parent, avoiding a global map lookup per tree at load time.
    for(const cell of index.cells.values()){
      const buckets=[[],[],[],[]];
      for(let i=cell.start;i<cell.end;i+=10){
        const shape=stems[data.getUint8(i+6)];
        if(!shape)continue;
        const h=data.getUint8(i+7)/16,t=data.getUint8(i+8)/256;
        const w=h*(.89+.31*t),s=w*sin(t*PI*2),c=w*cos(t*PI*2);
        const x=data.getUint16(i,true)/1024,z=data.getUint16(i+2,true)/1024;
        const y=data.getUint16(i+4,true)*.01;
        const u=Math.fround(cell.x+x+c*shape[0]+s*shape[1])-cell.x;
        const v=Math.fround(cell.z+z-s*shape[0]+c*shape[1])-cell.z;
        const r=max(.105,min(.822,w*shape[2]+.016));
        // Assign leaning trunks by their actual centre across a tile seam.
        let arr;
        if(u>=0&&u<64&&v>=0&&v<64)arr=buckets[floor(u/32)+2*floor(v/32)];
        else{
          const key=floor((cell.x+u)/32)+','+floor((cell.z+v)/32);
          if(!edge.has(key))edge.set(key,[]);
          arr=edge.get(key);
        }
        arr.push(cell.x+u,cell.z+v,y-.437,y+shape[3]*h,r);
        collider.count++;
      }
      buckets.forEach((b,i)=>{
        if(b.length)cells.set((cell.x/32+i%2)+','+(cell.z/32+(i>>1)),new Float32Array(b));
      });
    }
    for(const [key,extra] of edge){
      const old=cells.get(key);
      const list=new Float32Array((old?.length??0)+extra.length);
      if(old)list.set(old);
      list.set(extra,old?.length??0);
      cells.set(key,list);
    }
  }
  function clear(){
    cells.clear();
    collider.count=0;
  }
  return {collider,mount,clear};
}
