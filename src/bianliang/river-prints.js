// Pixel rectangles, including a clear gutter between neighbouring scans.
// Source aspect ratios also size the wooden frames in the rooms.
export const pageW=2688,pageH=2048;
export const catalogue={};
function row(top,height,items){
  const sizes=items.map(([,width,h])=>Math.round(width/h*height));
  const gap=Math.floor((pageW-sizes.reduce((a,b)=>a+b,0))/(1+items.length));
  let left=gap;
  for(const [i,[id,w,h]] of items.entries()){
    catalogue[id]={id,left,top,width:sizes[i],height,ratio:w/h};
    left+=sizes[i]+gap;
  }
}
row(10,720,[['1985.367',3400,2823],['1963.588',3400,2829],['1978.68',3400,2829]]);
row(751,806,[['1964.155',2711,3400],['1997.90',2143,3400],['1976.90',2082,3400],
  ['1987.37',2184,3400],['1966.115',1250,3400]]);
row(1581,456,[['1933.220',3400,605]]);
