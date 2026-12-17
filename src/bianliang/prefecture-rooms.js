import {signs,ink,gum,half,brass,METAL,PAINT,CLOTH} from '../world/landmark-joinery.js';
import {carpet,canopy} from './royal-seat.js';
import {footed,scroll} from './court-cabinetry.js';
import {nameBoard} from './palace-timber.js';

const red=0x6e261b,jade=0x2b514d,wax=0xa6482b;
const top=.279;
const {sin}=Math;

// Bundles are tied round the middle, marked by a folded title slip and
// carried in separate trays for the two offices on the court.
export function caseFiles(m,x,y,z,seed,count){
  const {box}=m;
  box(ink,x,y+.022,z,.643,.047,.358);
  for(const s of signs)box(gum,x+s*.319,y+.054,z,.046,.111,.364);
  for(let j=0;j<count;j++){
    const h=y+.089+.081*j,t=.074*sin(seed+j);
    const dx=x+.047*sin(j*3.176+seed);
    box(j%2?0x917147:0xb99561,dx,h,z,.442,.082,.279,CLOTH,0,t);
    box(0xc8b991,dx,h,z,.451,.066,.286,CLOTH,0,t);
    box(0x5e311f,dx,h,z,.041,.09,.308,CLOTH,0,t);
    box(0xe1c98f,dx+.134,h+.042,z,.062,.008,.227,CLOTH,0,t);
    box(wax,dx+.134,h+.034,z+.142,.045,.054,.018,PAINT,0,t);
  }
}

function courtroom(m,set,p,picture,u,v,sign){
  const {box}=m;
  const back=-v+.159,front=-.456;
  const z=(front+back)*.5,depth=front-back;
  box(0x703421,0,top*.5,z,7.593,top,depth);
  box(ink,0,.074,z,7.686,.098,depth+.086);
  box(gum,0,top-.027,z,7.739,.053,depth+.116);
  box(0x956434,0,top-.061,z,7.712,.016,depth+.13,METAL);
  m.floor(0,top,z,7.739,depth+.116);
  box(gum,0,.065,front+.219,3.872,.131,.394);
  m.floor(0,.131,front+.219,3.872,.394);
  carpet(m,0,v*.541,3.336,v*1.03,0x704137);
  picture(0,top,back+.174,7,3.516);
  canopy(m,z,5.052,7.442,depth-.127,0x314f4f);
  const face=front+.27;
  nameBoard(m,sign,0,4.042,face,3.633,.945);
  box(ink,0,4.556,face-.112,7.461,.199,.273);
  for(const s of signs){
    const x=3.721*s;
    m.solid(x,top,front-.063,.18,4.587,.193,'post');
    box(red,s*2.931,4.004,face-.118,.112,.936,.137);
    box(jade,s*2.931,3.534,face-.118,1.441,.121,.177,PAINT);
    box(brass,s*2.931,3.494,face+.004,1.429,.042,.071,METAL);
    set.put('lamp',s*2.637,top,-2.116);
  }
  const deskZ=-1.443;
  set.put('writing',0,top,deskZ);
  // A low lacquer modesty panel, corner fittings and paired document trays.
  box(red,0,top+.397,deskZ+.427,2.605,.552,.073,PAINT);
  box(0x8a4d31,0,top+.397,deskZ+.477,2.312,.411,.044);
  for(const s of signs){
    box(gum,0,top+.397+s*.239,deskZ+.482,2.488,.052,.056);
    box(brass,0,top+.397+s*.192,deskZ+.504,2.337,.011,.012,METAL);
    for(let j=0;j<6;j++){
      const x=s*(.192+j*.167);
      box(j%2?0x73341e:0x984727,x,top+.398,deskZ+.505,.119,.144,.013,PAINT,0,0,.7854);
    }
    footed(m,1.987*s,deskZ,top,.96,.913,.76);
    caseFiles(m,1.985*s,top+.76,deskZ,s,s<0?3:5);
    const a=s*(u-2.364);
    set.put('writing',a,0,-.213,-s*half);
    set.put(s<0?'shelf':'folios',a,0,-v+.052);
    set.put('lamp',s*(u-1.233),0,v-1.117);
    footed(m,a,v-.58,0,2.436,.641,.866);
    caseFiles(m,a-.516,.866,v-.58,4+s,2);
    for(let i=0;i<4;i++)scroll(m,a+.54,.931+(i>>1)*.112,v-.714+i%2*.137,.767,half);
  }
}

function office(m,set,p,picture,u,v){
  const archive=p.room==='records';
  const left=p.room==='registry';
  // A free centre aisle allows visitors to walk right up to both desks.
  for(const s of signs){
    const a=(u-1.951)*s;
    if(!archive||s<0)set.put('writing',a,0,.177);
    else{
      footed(m,a,.379,0,2.485,.932,.816);
      for(let j=-1;j<2;j++)caseFiles(m,a+j*.724,.816,.358,j,4-j);
    }
    set.put(s<0?'folios':'shelf',a,0,-v+.124);
    set.put((s>0)===left?'shelf':'folios',s*2.087,0,-v+.124);
    set.put('lamp',s*2.754,0,-.478);
  }
  carpet(m,0,.232,2.99,2*v-.408,archive?0x294847:left?0x6d3926:0x475451);
  if(!archive)caseFiles(m,left?-.741:.741,0,-v+.916,7,2);
}

export function courtDecor(p){
  if(p.room!=='judgment')return {fit:office,page:p.room==='registry'?'registry':'inventory',
    name:'prefecture-office-'+p.room};
  const sign={label:'明鏡高懸',d:0,red};
  return {sign,name:'yamen-courtroom-interior',page:'river',
    fit:(m,set,plan,picture,u,v)=>courtroom(m,set,plan,picture,u,v,sign)};
}
