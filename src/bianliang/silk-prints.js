// Image bounds on unflipped paper in public/assets/surfaces/liyuan-silk.webp.
// Keep the proportions of the scanned scrolls. Each leaf has a gutter.
export const sheetWidth=2688,sheetHeight=1344;
export const works=[
  ['1953.126',3400,525],
  ['1981.34',1651,3400],['1982.53',1734,3400],
  ['1982.138',1532,3400],['1988.20',1623,3400],
  ['1971.26',1608,3400],['1981.54',1956,3400],
].map(([id,w,h],i)=>{
  const scale=i?Math.min(426/w,884/h):2664/w;
  const width=Math.round(w*scale),height=Math.round(h*scale);
  const left=i?448*(i-1)+Math.round((448-width)/2):12;
  return {id,width,height,left,top:i?885-Math.round(height/2):10};
});
