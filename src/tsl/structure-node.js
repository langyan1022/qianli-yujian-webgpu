import {DoubleSide} from 'three/webgpu';
import {
  abs, attribute, clamp, diffuseColor, dot, float, floor, fract, fwidth, mix,
  modelWorldMatrix, normalWorldGeometry, positionGeometry, positionWorld, select, smoothstep, uv, vec2, vec3, vertexColor,
} from 'three/tsl';
import {GLOBAL_WIND_UNIFORMS} from '../wind-field.js';
import {SongStandardNodeMaterial,tslNoise2} from './material-base.js';
import {horizontalGradient,scan,surfaceNormal,surfaceRoughness} from './surface-maps.js';
import {PLANK} from '../world/architectural-mesh.js';
import {tileCourses} from './ward-tiles.js';

// Separate finishes inside a single instanced draw. Texture repeats are
// measured in metres, the courses in tiles, the sash in vertical bars.
export function structureMaterial(night,near,castMetal=false,indoor=false,{planks=false}={}){
  const mat=new SongStandardNodeMaterial({snowProfile:indoor?null:'roof',vertexColors:true,side:DoubleSide});
  mat.name=near?'song-joinery':'song-distant-roofs';
  mat.sharedSurface=night?.groupNode?.shared===true;
  const id=attribute('finishId','float');
  const is=k=>float(abs(id.sub(k)).lessThan(.25));
  const paving=is(11),brick=is(13);
  const roof=is(1),sash=is(2),stone=is(3).add(paving).add(brick),lime=is(4),reed=is(5);
  const seal=is(6),gilt=is(7),lamp=is(9),earth=is(10);
  const n=abs(normalWorldGeometry),p=positionWorld,t=uv();
  const lateral=n.x.greaterThan(n.z),deck=n.y.greaterThan(.69);
  const facing=vec2(select(lateral,p.z,p.x),p.y);
  const metre=select(deck,p.xz,facing);
  const sample=(key,w,h)=>scan(key,metre.div(vec2(w,h)));
  const worn=sample('worn_mossy_plasterwall',2.86,2.05);
  const streak=tslNoise2(p.xz.mul(.718).add(p.y.mul(.356)));
  const age=clamp(dot(worn.albedo,vec3(.67,.826,.702)).add(.644),.793,1.21);
  const patina=mix(.862,1.109,streak);
  const base=float(1).sub(smoothstep(.028,.917,positionGeometry.y));
  const wet=GLOBAL_WIND_UNIFORMS.uRainIntensity;
  const rain=indoor?float(0):wet.mul(clamp(roof.mul(.72).add(stone.mul(.55)).add(.236),.2,.97));
  const one=float(1);
  let hue=age,opening=float(.48),roughness=worn.roughness;
  if(near){
    // The source oak scan has ten strips with the grain running along V.
    // Sample one per board. Its grain and edge bevel follow the local
    // wharf frame even on a bend where the shoreline turns through 90°.
    const plank=planks?is(PLANK).mul(float(deck)):float(0);
    const offset=fract(vertexColor().g.mul(37.291));
    const along=vec2(floor(offset.mul(10)).mul(.1).add(.011).add(t.y.mul(.078)),
      positionGeometry.x.mul(.358).add(offset));
    const oak=planks?scan('wood_planks_dirt',mix(metre.div(vec2(2.05,2.553)),along,plank))
      :sample('wood_planks_dirt',2.05,2.553);
    const rock=sample('marble_cliff_06',1.381,1.397);
    const straw=scan('thatch_roof_angled',select(t.y.greaterThan(-.5),t,metre.div(vec2(1.769,1.971))));
    const wood=clamp(dot(oak.albedo,vec3(1.38,1.853,1.724)).add(.490),.571,1.41);
    const vein=clamp(dot(rock.albedo,vec3(.621,.638,.616)).add(.716),.723,1.27);
    const hay=clamp(dot(straw.albedo,vec3(2.76,3.42,3.12)).add(.308),.406,1.78);
    const painted=mix(wood,1,seal.mul(.352).add(gilt.mul(.566)));
    const course=tileCourses(p,t);
    const glaze=age.mul(mix(1,course.clay,course.clarity));
    hue=mix(mix(mix(mix(painted,age,lime),vein,stone),glaze,roof),hay,reed);
    hue=mix(hue,age.mul(mix(.69,1.119,tslNoise2(p.xz.mul(1.927)))),earth);
    const line=(q,r)=>{
      const edge=abs(fract(q.add(.5)).sub(.5));
      const aa=clamp(fwidth(q).mul(.475),.004,.22);
      const gate=one.sub(smoothstep(float(r).sub(aa),float(r).add(aa),edge));
      return mix(gate,2*r,smoothstep(.14,.593,fwidth(q)));
    };
    // Stagger the flagstones in the frame of the building. Filter the
    // joints using continuous (pre-offset) derivatives even at course ends.
    // Vertical brickwork uses the wall projection. The pitch of its
    // courses is independent of the larger horizontal paving stones.
    const q=mix(positionGeometry.xz.div(vec2(.887,.51)),metre.div(vec2(.409,.137)),brick);
    const cell=vec2(q.x.add(fract(floor(q.y).mul(.5))),q.y);
    const seam=(a,dx,r)=>{
      const dist=abs(fract(a.add(.5)).sub(.5));
      const aa=clamp(dx.mul(.478),.001,.281);
      const gap=one.sub(smoothstep(float(r).sub(aa),float(r).add(aa),dist));
      const lip=one.sub(smoothstep(float(r*2.7).sub(aa),float(r*3.3).add(aa),dist));
      return one.add(lip.mul(.121).sub(gap.mul(.671)).mul(one.sub(smoothstep(.068,.371,dx))));
    };
    const slab=seam(cell.x,fwidth(q.x),.0071).mul(seam(cell.y,fwidth(q.y),.0118));
    if(planks){
      const joint=seam(t.y,fwidth(t.y),.015).mul(seam(t.x,fwidth(t.x),.0015));
      hue=hue.mul(mix(1,joint,plank));
    }
    const value=tslNoise2(floor(cell).mul(5.391));
    hue=hue.mul(mix(1,slab.mul(mix(.831,1.108,value)),paving.mul(float(deck)).add(brick)));
    const cross=one.sub(line(t.x.mul(.5).add(t.y.mul(4)),.046))
      .mul(one.sub(line(t.x.mul(.5).sub(t.y.mul(4)),.046)));
    opening=one.sub(line(t.x,.076)).mul(one.sub(line(t.y.mul(4),.043)))
      .mul(mix(1,cross,smoothstep(.724,.764,t.y)));
    const skin=mix(oak.xy.mul(.452),worn.xy.mul(.355),lime.add(roof).add(earth));
    let grad=mix(mix(skin,rock.xy.mul(.264),stone),straw.xy.mul(.798),reed);
    if(indoor){
      const textile=scan('hessian_380',metre.div(.58));
      hue=mix(hue,clamp(dot(textile.albedo,vec3(.766,.947,.698)).add(.366),.561,1.384),is(8));
      grad=mix(grad,textile.xy.mul(.19),is(8));
    }
    const face=select(lateral,vec3(0,grad.y,grad.x),vec3(grad,0));
    const mapped=select(deck,horizontalGradient(grad),face);
    const relief=course.gradient.mul(roof.mul(course.clarity));
    const boardNormal=planks?modelWorldMatrix[0].xyz.mul(grad.y.negate())
      .sub(modelWorldMatrix[2].xyz.mul(grad.x)):mapped;
    const worldGradient=planks?mix(mapped,boardNormal,plank):mapped;
    mat.normalNode=surfaceNormal(worldGradient.mul(one.sub(sash).sub(gilt)).add(relief));
    roughness=mix(mix(oak.roughness,rock.roughness,stone),worn.roughness,lime.add(roof).add(earth));
  }
  const bronze=castMetal?is(12):float(0);
  // Polishing survives along cast edges. Broad faces take on irregular
  // blue-green oxidation, strongest where the plaster scan is dark.
  const oxidised=castMetal?smoothstep(.277,.777,streak.mul(.463).add(float(1.16).sub(age).mul(2.41))):float(0);
  const lacquer=clamp(roughness.mul(.765).add(.154).sub(seal.mul(.161)).sub(gilt.mul(.391)),.25,.922);
  mat.roughnessNode=surfaceRoughness(mix(lacquer,mix(.436,.843,oxidised),bronze),rain);
  mat.metalnessNode=gilt.mul(.67).add(bronze.mul(mix(.786,.116,oxidised)));
  const paper=sash.mul(opening);
  const lampLight=mix(vec3(.916,.222,.039),vec3(1,.607,.218),clamp(vertexColor().r,0,1));
  const panes=mix(.12,.849,streak).mul(paper);
  mat.emissiveNode=lampLight.mul(panes.add(lamp.mul(2.14))).mul(night);
  mat.postDiffuseColorNode=()=>{
    const shade=hue.mul(patina).mul(one.sub(base.mul(.216))).mul(one.sub(rain.mul(.375)));
    let diffuse=diffuseColor.rgb.mul(shade);
    if(castMetal){
      const tarnish=mix(vec3(1.244,.989,.75),vec3(.328,.776,.796),oxidised);
      const value=diffuseColor.rgb.mul(tarnish).mul(age).mul(patina);
      diffuse=mix(diffuse,value,bronze);
    }
    const wood=vec3(.042,.021,.011).mul(patina);
    return mix(diffuse,mix(wood,diffuseColor.rgb.mul(.968),opening),sash);
  };
  return mat;
}
