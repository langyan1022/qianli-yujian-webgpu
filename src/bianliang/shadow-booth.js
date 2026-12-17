import {gum,ink,cedar,brass,CLOTH,METAL,PAINT,signs} from '../world/landmark-joinery.js';
import {boards,playerLine} from './washe-plan.js';
import {swag,streamer} from './wine-drapery.js';

export const cloth={width:4.862,height:2.079,sill:.711,z:playerLine+.032};

// Fixed even while the players are away. A short apron at each end
// leaves the two backstage doors and both treads open on the outside.
export function shadowBooth(m,site){
  const {box,strut,solid}=m;
  const {width:w,height:h,sill,z}=cloth;
  const y=boards.height,lo=y+sill,top=lo+h;
  box(0xc5a66c,0,lo+h*.5,z,w,h,.021,CLOTH);
  box(site.cloth,0,y+sill*.5,z,w,sill-.034,.084,CLOTH);
  for(const r of [lo,top]){
    box(ink,0,r,z,w+.227,.092,.123);
    box(brass,0,r,z+.07,w+.191,.021,.02,METAL);
  }
  for(const f of signs){
    const u=f*(w*.5+.024);
    box(site.red,u,y+1.515,z,.137,3.053,.144,PAINT);
    box(gum,u,y+.118,z,.268,.236,.793);
    strut([u,y+.218,z-.29],[u,y+.667,z],.106,.106,cedar);
    strut([u,y+.218,z+.29],[u,y+.667,z],.106,.106,cedar);
    box(brass,u,y+.284,z,.151,.083,.157,METAL);
    box(ink,u,top+.146,z,.228,.122,.215);
    box(site.trim,u,top+.244,z,.297,.081,.261,PAINT);
    streamer(m,u+f*.143,top+.214,z+.093,.253,2.719,site.cloth);
    for(let i=0;i<3;i++)box(brass,u+f*.143,top-.067-i*.053,z+.126,.257,.021,.014,METAL);
    solid(u,y,z,.26,.6,.793,'screen-foot');
    const x=f*1.839;
    box(gum,x,top+.126,z-.294,.078,.087,.701);
    box(ink,x,top-.345,z-.517,.018,.952,.018);
    m.light(x,top-1.184,z-.517,.159);
    solid(x,top-1.619,z-.517,.382,1.863,.393,'screen-lamp');
  }
  for(let j=-2;j<=2;j++){
    const x=j*w/5;
    swag(m,x,lo-.089,z+.096,w*.201,.312,site.trim);
    box(0xf0b44c,x,lo-.523,z+.075,.043,.203,.042,METAL);
  }
  box(gum,0,top+.156,z,w+.84,.113,.227);
  box(brass,0,top+.17,z+.116,w+.842,.022,.017,METAL);
  solid(0,y,z,w+.307,h+sill+.154,.187,'shadow-screen');
}
