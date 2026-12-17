// Street gates stay at z + 30. All audience marks, stairs and props are
// measured from the same street datum, in metres, facing south (+Z).
export const playhouses=[
  {x:595,z:295,name:'桑家瓦子',sign:'百戲臺',company:'彩丸',kind:'cascade',
    red:0x8a3122,trim:0x25504a,cloth:0xa13324,roof:0x37464a},
  {x:-595,z:635,name:'中瓦子',sign:'蓮花棚',company:'悬丝',kind:'strings',
    red:0x692b20,trim:0x236260,cloth:0x20615c,roof:0x315352},
  {x:-315,z:1270,name:'南瓦子',sign:'映月棚',company:'影戏',kind:'shadow',
    red:0x6f3625,trim:0x2f4859,cloth:0x3e4a68,roof:0x454849},
];
export function openAt(site,hour){
  if(site.kind==='shadow')return hour>=16.33&&hour<23.82;
  if(site.kind==='strings')return hour>=5.063&&hour<22.814;
  return hour>=7.213&&hour<22.664;
}

export const court={y:2.6,plinth:.133,wall:25.9,gate:19.563,back:-21.776,
  wing:17.136,wingZ:2.21,side:3.293,bay:4.716};
export const floorY=court.y+court.plinth;
export const boards={
  front:-4.547,depth:10.532,width:18.82,height:1.113,
  stair:5.782,stairW:2.466,treads:6,run:.346,exit:5.782,screen:-11.091,
};
export const stageY=floorY+boards.height,playerLine=-7.163;
export const rows=[.721,4.754,8.69,12.612];
export const boxSeats=[-7.222,-2.506,6.926,11.642];
export const benchH=.429;
export const seatMarks=[];
for(const side of [-1,1]){
  for(const [row,z] of rows.entries()){
    const x=side*(4.56+(row%2?.247:0));
    seatMarks.push({x,z,side,row,w:4.988});
  }
}
