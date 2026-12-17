import {MathUtils} from 'three/webgpu';
import {shopPoint} from './shop-plan.js';
import {storey, loft, doorHeight, roofSpec} from './street-bays.js';

// Names are in reading order. paintedSigns reverses grapheme clusters when
// drawing the horizontal boards. The colours belong to the hanging cloth.
const names={
  wine:['同春酒樓','趙家酒肆','江月酒坊','聚仙正店','杏花村釀'],
  silk:['吳家綢莊','錦雲布行','三彩堂','華錦綾羅','素練絲行'],
  tea:['聽雨茶坊','清風茶肆','柳岸茶坊','南山新茗','龍井茶行'],
  books:['墨香書肆','文淵齋','五柳書坊','松雲書屋','永和印鋪'],
  spice:['德安藥鋪','胡記香料','廣和香鋪','益壽堂','五味香行'],
  china:['雨青瓷行','江南窯貨','永盛瓷鋪','青玉堂','宋家陶器'],
};
const surnames=[...'張錢呂方許陶趙程沈林高杜賀蘇姚孫胡潘陸范徐劉石周何董祝田包楊鄭羅'];
const trades=Object.keys(names);
const labels={wine:'酒坊',silk:'綢莊',tea:'茶肆',books:'書局',spice:'香鋪',china:'瓷行'};

// Process a neighbourhood in stable plot order. Never give two entries the
// same horizontal board, and break up clusters of the same trade.
export function nameShops(shops){
  const taken=new Set(),seen=[],counts=new Map();
  for(const site of shops){
    const start=trades.indexOf(site.trade);
    let best=Infinity,chosen=site.trade;
    const bridge=site.x===154&&site.z===878.35;
    for(let i=0;i<trades.length;i++){
      const trade=trades[(start+i)%trades.length];
      let score=(counts.get(trade)??0)*.37+i*.127;
      for(const other of seen){
        if(other.trade!==trade)continue;
        const d=Math.hypot(site.x-other.x,site.z-other.z);
        score+=Math.max(0,1-d/17)*9;
      }
      if(score<best){chosen=trade;best=score;}
      if(bridge)break;
    }
    const serial=counts.get(chosen)??0;
    counts.set(chosen,serial+1);
    site.trade=chosen;
    let title=names[chosen][serial];
    if(title===undefined){
      let n=serial-names[chosen].length;
      const offset=trades.indexOf(chosen)*7;
      do{
        title=surnames[(offset+n)%surnames.length]+(n%2?'記':'家')+labels[chosen];
        n++;
      }while(taken.has(title)&&n<=surnames.length+names[chosen].length);
    }
    if(taken.has(title))throw new Error('重複的商鋪字號 '+title);
    site.sign=title;
    taken.add(title);
    seen.push(site);
  }
  return shops.map(s=>s.sign);
}
const fabric=[0x923422,0x3d6064,0x978049,0x4e6486,0xb36032,0x848463,0x764842];
const people=['song-commoner','song-elder-matron','song-woman-tan','song-laborer','song-woman','song-peasant-woman'];
const {sin,cos,abs}=Math;
export const streetFrame={
  wallHeight:storey,doorHeight,roofHeight:storey+roofSpec.roofRise,
  upper:loft,
};

export function streetAddress(plot,serial){
  const {x,y,z,yaw,scale,variant,main,commercial,flag}=plot;
  // Sparse merchants in the rear lanes and nearly continuous business on
  // the two axes. Leave the houses outside of the street guilds unlettered.
  const salt=Math.abs(Math.round(x*47.36+z*9.53));
  const row=Math.floor(salt/17);
  const staffed=commercial&&(main?serial%7!==2:flag&&row%4!==0||row%7===0);
  const index=x===154&&z===878.35?0:(row+serial*7)%trades.length;
  const trade=trades[index],sign=names[trade][Math.floor(salt/23)%5];
  const address={...plot,staffed,trade,sign,index:serial,c:cos(yaw),s:sin(yaw),
    upper:variant===3,dye:plot.dye??fabric[salt%fabric.length],
    key:people[(serial*5+Math.floor(salt/29))%people.length],color:salt%5,
    openShade:commercial&&(main||flag||salt%3!==1),
    opened:5.227+(salt%7)*.304,
    closed:(trade==='wine'?22.293:trade==='books'?18.341:19.718)+(row%5)*.33,
    drop:0,
  };
  if(staffed){
    // Counter and floor are world heights. The plot's X/Z scale can range
    // from 0.86 to 1 without changing a person's stance or eye level.
    const [ax,,az]=shopPoint(address,0,0,1.382-.451/scale);
    address.till={position:[ax,y+.1,az],height:.856,visibleRange:36};
  }
  return address;
}

export function screenDrop(site,hour){
  return 1-MathUtils.smoothstep(hour,site.opened-.144,site.opened+.181)
    * (1-MathUtils.smoothstep(hour,site.closed-.192,site.closed+.163));
}

export function inFrontOfShop({x,z,c,s},viewer){
  if(!viewer)return true;
  const dx=viewer.x-x,dz=viewer.z-z;
  const forward=s*dx+c*dz;
  return forward>-.1 && abs(c*dx-s*dz)<Math.max(2.7,forward*2.716);
}
