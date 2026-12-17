import { registerWalkablePlatform, registerWalkableRamp } from '../walkable-surfaces.js';
import { pushAlignedOrObbCollider } from '../song-metrics.js';
import { clipsEaves, reserveEaves } from './rural-plan.js';
import { BENCH_HEIGHT } from './bench-pose.js';

function pavilionJoinery(group,mats,box,s) {
  const timber=mats.timber??mats.wood, dark=mats.darkWood??timber;
  const chair=.57+BENCH_HEIGHT/s;
  function member(w,h,d,x,y,z,mat=timber) {return box(group,[w,h,d],[x,y,z],mat);}
  member(8.23,.141,6.75,0,4.887,0,dark);
  for(let i=-7;i<=7;i++) member(.11,.13,7.55,i*.531,4.761,0);
  for(const sign of [-1,1]){
    member(.237,.244,6.91,sign*3.7,4.087,0,dark);
    member(7.91,.244,.237,0,4.087,sign*3,dark);
    member(8.11,.066,.26,0,4.223,sign*3);
    member(.278,.066,6.26,sign*3.7,4.223,0);
    // Bench boards step over a deep apron and tenoned posts. The finished
    // height, unlike the span, is measured against the guests' leg length.
    const x=sign*3.455,rail=sign*3.71;
    member(.585,.115,5.69,x,chair-.0575,0);
    member(.52,.048,5.62,x,chair-.139,0,dark);
    member(.077,.094,5.88,rail,1.159,0);
    member(.152,.103,6.22,rail,1.549,0,dark);
    member(.165,.041,6.23,rail,1.621,0);
    for(let i=-2;i<=2;i++){
      member(.42,chair-.709,.18,x,.57+(chair-.709)*.5,i*1.271,dark);
      member(.1,.7,.112,rail,1.233,i*1.271,dark);
    }
    for(let i=-6;i<=6;i++){
      member(.048,.501,.04,rail,1.342,i*.421-.102).rotation.x=.82;
      member(.048,.501,.04,rail,1.342,i*.421+.102).rotation.x=-.82;
    }
    for(const end of [-1,1]){
      member(.586,.137,.586,sign*3.7,.63,end*3,mats.stoneSlab??mats.rock);
      member(.456,.123,.456,sign*3.7,.747,end*3,mats.stoneSlab??mats.rock);
      member(.49,.185,.49,sign*3.7,3.951,end*3,timber);
      member(.199,.221,1.79,sign*3.7,3.613,end*2.39,dark).rotation.x=end*.519;
    }
  }
}

// Free-standing roadside pavilions are placed after the houses. Check the
// full roof as well as both flights, which project beyond the stone plinth.
export function placeVillagePavilion(build,parent,x0,z0,scale,mats,colliders,groundAt) {
  const guard=groundAt.collisionGuard;
  for(let ring=0;ring<=10;ring++){
    const count=ring ? 12+ring*3 : 1;
    for(let i=0;i<count;i++){
      const a=i*2*Math.PI/count+ring*.381;
      const x=x0+2.26*ring*Math.cos(a),z=z0+2.26*ring*Math.sin(a);
      const area={x,z,width:12.06*scale,depth:11*scale,yaw:0};
      if (clipsEaves(groundAt,area)
        || guard?.obbOverlapsObstacle(x,z,5.4*scale,5.3*scale,0,.65,'all')
        || guard?.obbOverlapsObstacle(x,z,1.82*scale,6.45*scale,0,.64,'all')
        || guard?.obbOverlapsRoad(x,z,4.7*scale,4.2*scale,0,.15)
        || groundAt.obbOverlapsPaddy?.(x,z,5*scale,6*scale,0,.52)
        || groundAt.isNearWaterfall?.(x,z,6*scale)) continue;
      const y=groundAt(x,z);
      if(!(y>.98))continue;
      let variation=0;
      for(const dx of [-4.6,0,4.6])for(const dz of [-1,0,1]){
        const h=groundAt(x+dx*scale,z+dz*(dx?4.1:6.3)*scale);
        variation=Math.max(variation,Math.abs(y-h));
      }
      if(variation>.346*scale)continue;
      const group=build(parent,x,z,scale,mats,colliders,groundAt,{rest:true});
      reserveEaves(groundAt,area);
      return group;
    }
  }
  return null;
}

export function openPavilion(group,mats,colliders,groundAt,box,base,depth) {
  const s=group.scale.x,{x,z}=group.position;
  const top=base+.57*s;
  const common={ox:x,oz:z,yaw:0,scale:s,baseY:base};
  group.name='lane-rest-pavilion';
  group.userData.hasPhysicalWalls=true;
  pavilionJoinery(group,mats,box,s);
  const seed=Math.abs(Math.floor(x*77+z*147));
  const side=seed%2===0?1:-1;
  const site={x,y:base,z,s,side,seed,floor:top,teaX:side*2.25,teaZ:((seed%3)-1)*.553};
  (groundAt.villagePavilions??=[]).push(site);
  pushAlignedOrObbCollider(colliders,{...common,tag:'pavilion-tea',lx:site.teaX,lz:site.teaZ,
    ly0:.57,w:.473/s,d:.769/s,h:.819/s});
  registerWalkablePlatform(group,{width:9.1,depth:8.12,baseY:-depth,topY:.57});
  for(const sign of [-1,1]){
    let steps=2;
    let drop=0;
    // Finish on the next strip of actual terrain, even on a cross slope.
    for(let k=0;k<5;k++){
      const edge=groundAt(x,z+sign*(4.18+.35*steps)*s);
      drop=(top-edge)/s;
      const wanted=Math.min(8,Math.max(2,Math.ceil(drop*s/.173)));
      if(wanted===steps)break;
      steps=wanted;
    }
    const end=4.18+.35*steps;
    drop=(top-groundAt(x,z+sign*end*s))/s;
    for(let i=1;i<steps;i++){
      const h=.57-drop*i/steps;
      const rise=Math.max(.237,h+depth*.57);
      box(group,[2.84+i*.036,rise,.382],[0,h-rise*.5,sign*(4.18+.35*i)],mats.stoneSlab??mats.rock);
    }
    registerWalkableRamp(group,{width:2.68,zStart:sign*4.18,zEnd:sign*end,yStart:.57,yEnd:.57-drop,stepPad:0});
    pushAlignedOrObbCollider(colliders,{...common,tag:'pavilion-rail',lx:3.49*sign,
      lz:0,ly0:.56,w:.658,d:5.77,h:1.13});
    for(const side of [-1,1]){
      pushAlignedOrObbCollider(colliders,{...common,tag:'pavilion-post',lx:3.7*side,
        lz:3*sign,ly0:.55,w:.52,d:.52,h:4.38});
    }
  }
  pushAlignedOrObbCollider(colliders,{...common,tag:'pavilion-roof',lx:0,lz:0,ly0:4.64,w:10.74,d:9.6,h:1.51});
}
