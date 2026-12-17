import {SONG_BUILDING_BY_ID} from '../song-building-assets.js';

// The plot around the prefecture was reserved before the regular grid
// was sampled. Infill follows the court wall and leaves a lane on each
// side, plus a broad east-west approach facing the drum and notice.
const homes=[
  [-318.372,258.161,1,1.024],[-318.872,280.102,0,.972],
  [-318.436,302.547,1,1.083],[-318.937,324.886,2,1.059],
  [-194.532,258.14,3,1.037],[-194.143,280.531,2,.998],
  [-194.428,303.009,3,1.112],[-194.579,325.533,0,1.01],
  [-318.756,360.827,1,1.124],[-278.429,362.697,2,1.073],
  [-225.318,362.813,2,1.086],
];
const shop='two-story-shop',house='whitewall-courtyard',gate='courtyard-gate-wall';
const inn='inn-stable-yard',hall='xieshan-hall',gallery='corridor-hall';

// Position, quarter turn, prototype, width, depth, height, board.
const fronts=[
  // Leave a clear approach to the stable yard past the north wall of 許宅.
  [-295.518,256.531,0,inn,1.219,1.221,1.163,'柳岸客舍'],
  [-276.23,258.345,0,house,1.241,1.104,1.082],
  [-257.912,258.479,0,hall,1.312,1.287,1.128,'校書堂'],
  [-236.146,258.067,0,gate,1.135,1.127,1.086,'何宅'],
  [-214.248,258.414,0,shop,1.29,1.392,1.197,'久安藥鋪'],
  [-296.413,280.461,1,gate,1.151,1.176,1.112,'許宅'],
  [-296.157,300.664,1,shop,1.272,1.31,1.116,'李家茶坊'],
  [-295.235,318.367,1,shop,1.194,1.229,1.246,'松煙墨莊'],
  [-295.971,334.207,1,house,1.183,1.189,1.096],
  [-214.478,279.088,3,house,1.327,1.158,1.16],
  [-214.163,296.291,3,shop,1.276,1.339,1.126,'杜家書肆'],
  [-214.153,314.66,3,hall,1.118,1.264,1.133,'春暉堂'],
  [-214.57,333.741,3,shop,1.354,1.197,1.184,'盧家紙鋪'],
  [-298.148,360.763,2,shop,1.216,1.293,1.062,'萬成布莊'],
  [-206.813,355.13,2,shop,1.275,1.093,1.266,'汴水酒家'],
  [-317.954,341.154,0,gallery,1.142,.883,.983,'書畫廊'],
];

export function prefectureStreets(courts,placements,buildings,groundAt){
  const startId=43000;
  for(const [i,[x,z,turn,sy]] of homes.entries()){
    courts.push({x,z,yaw:turn*Math.PI/2,sy,id:startId+i});
  }
  for(const [x,z,turn,kind,scaleX,scaleZ,scaleY,label] of fronts){
    const id='song-'+kind;
    const y=groundAt(x,z)+(kind===inn?.063:0);
    placements.push({id,x,y,z,yaw:turn*Math.PI/2,label,scaleX,scaleY,scaleZ,
      scaleXZ:scaleZ,region:'urban',disableDNA:true,skipAutoGreenery:true});
    const {width:w,depth:d}=SONG_BUILDING_BY_ID[id],swap=turn%2;
    buildings.push({x,z,width:swap?d*scaleZ:w*scaleX,depth:swap?w*scaleX:d*scaleZ,kind:'bianliang-sculpted-'+id});
  }
  return fronts.length;
}
