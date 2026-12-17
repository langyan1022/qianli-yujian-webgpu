import {lanePath} from './verge-life.js';
import {grounds,gardenPoint} from './outer-plan.js';

// The front column, rear benches and edges of the pools are all kept
// clear. On the two cross paths travellers stay to the outside of the
// approach, leaving the centre for someone walking through the garden.
export function outerVisitors(){
  return grounds.map((p,site)=>{
    const plans=[];
    function lane(kind,speed,night,...points){
      const path=lanePath(points.map(([u,v])=>{
        const {x,z}=gardenPoint(p,u,v);
        return [x,z];
      }));
      const phase=(plans.length*.618033989+p.seed*.28121)%1;
      plans.push({kind,path,speed,night,pause:1.79+phase*2.33,phase});
    }
    function observe(kind,u,v,turn,night=false,field){
      const pos=gardenPoint(p,u,v),heading=turn+p.yaw;
      const path={...pos,ux:Math.sin(heading),uz:Math.cos(heading),length:0};
      plans.push({kind,path,speed:0,night,field,pause:0,phase:plans.length*.113});
    }
    const pop=site===2?'porter':'lady';
    lane('townsfolk',.834,true,[-1.376,34.358],[-1.182,24.782],[-1.675,18.321],[-1.55,14.707]);
    lane(pop,.866,false,[1.562,21.422],[1.283,14.82],[1.671,9.616],[1.421,4.521]);
    lane('scholar',.688,true,[-1.159,9.47],[-1.741,3.155],[-1.34,-3.033]);
    lane('child',1.184,false,[-3.119,13.729],[-11.169,13.901],[-18.373,13.736]);
    lane('merchant',.913,false,[3.413,-3.483],[10.119,-3.381],[17.121,-3.437]);
    lane('townsfolk',.942,true,[-19.175,-5.352],[-15.676,-5.538],[-10.153,-5.347],[-4.245,-5.371]);
    lane('lady',.678,false,[3.061,11.778],[9.668,11.839],[17.431,11.776]);
    lane(site===2?'porter':'scholar',.796,true,[21.396,10.488],[21.517,4.118],[21.401,-3.088]);
    lane('cat',.635,true,[-21.34,8.759],[-21.497,4.791],[-21.39,-1.498]);
    lane('dog',.916,false,[5.476,31.413],[3.661,33.522],[7.289,35.346]);
    lane('townsfolk',.857,false,[-13.468,-20.442],[-13.418,-15.114],[-13.503,-7.29]);
    lane('merchant',.746,false,[15.444,-19.81],[15.479,-15.134],[15.456,-7.102]);
    if(site===0){
      observe('lady',4.551,3.167,1.396);
      observe('child',4.748,4.221,1.766);
      observe('scholar',-4.737,2.494,-1.342,true);
      lane('child',1.011,false,[9.731,10.865],[14.006,10.721],[17.982,9.047]);
      observe('porter',-17.819,27.592,.057,false,{key:'song-laborer',seed:171,grain:true});
    }else if(site===1){
      observe('lady',3.738,7.66,1.495);
      observe('townsfolk',-6.762,4.518,3.086);
      observe('child',-7.996,4.037,2.995);
      lane('lady',.655,true,[11.501,-2.521],[11.527,4.234],[11.307,10.447]);
      lane('scholar',.681,false,[-11.761,9.852],[-11.553,4.273],[-11.657,-1.417]);
    }else{
      for(const [u,v,sign,i,grain] of [[-7.719,3.659,-1,0,false],[9.215,4.63,1,1,true],
        [14.876,3.774,-1,2,true],[-11.322,14.898,1,3,true],[12.724,14.893,1,4,false]]){
        observe(i%2?'porter':'lady',u,v,sign<0?Math.PI:0,false,
          {key:i%2?'song-laborer':'song-peasant-woman',seed:175+i,grain});
      }
      lane('chicken',.663,false,[22.598,18.036],[22.852,16.618],[24.576,16.303]);
      lane('chicken',.527,false,[22.622,22.785],[23.851,20.302],[24.597,17.467]);
    }
    return {x:p.x,z:p.z,plans};
  });
}
