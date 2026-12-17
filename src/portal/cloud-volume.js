// Periodic three-dimensional value noise. Compute once, on the game's
// existing device, instead of baking or downloading a movie of the trip.
export const bakeField = /* wgsl */ `
@group(0) @binding(0) var field: texture_storage_3d<rgba8unorm, write>;

fn hash(p: vec3u) -> f32 {
  var h = p.x * 1973u + p.y * 9277u + p.z * 26699u + 911u;
  h = (h ^ (h >> 16u)) * 0x7feb352du;
  h = (h ^ (h >> 15u)) * 0x846ca68bu;
  return f32(h ^ (h >> 16u)) / 4294967296.;
}

fn noise(v: vec3f, cells: u32) -> f32 {
  let p = v * f32(cells);
  let a = vec3u(floor(p));
  let b = (a + vec3u(1u)) % vec3u(cells);
  let f = smoothstep(vec3f(0),vec3f(1),fract(p));
  let lo = mix(mix(hash(a), hash(vec3u(b.x, a.yz)), f.x),
               mix(hash(vec3u(a.x,b.y,a.z)), hash(vec3u(b.xy,a.z)), f.x), f.y);
  let hi = mix(mix(hash(vec3u(a.xy,b.z)), hash(vec3u(b.x,a.y,b.z)), f.x),
               mix(hash(vec3u(a.x,b.yz)), hash(b), f.x), f.y);
  return mix(lo,hi,f.z);
}

@compute @workgroup_size(4,4,4)
fn build(@builtin(global_invocation_id) id: vec3u) {
  let p = (vec3f(id)+.5)/vec3f(textureDimensions(field));
  let a = noise(p,4);
  let b = noise(p.yzx,8);
  let c = noise(p.zxy,16);
  let d = noise(p,32);
  let low = a*.56 + b*.27 + c*.12 + d*.05;
  let ridge = abs(2.*vec3f(b,c,d)-1.);
  let detail = dot(ridge,vec3f(.56,.29,.15));
  textureStore(field, vec3i(id), vec4f(low, detail, b, d));
}
`;

// World-space cloud banks. The camera passes through a lit gap between
// them. The old sky painting now sits at infinity behind the moving volume.
export const flightShader = /* wgsl */ `
struct Frame {
  size: vec2f,
  progress: f32,
  cover: f32,
  wind: f32,
};
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var field: texture_3d<f32>;
@group(0) @binding(2) var sky: texture_2d<f32>;
@group(0) @binding(3) var repeatLinear: sampler;

@vertex fn screen(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32((i << 1u) & 2u)*2.-1.,f32(i & 2u)*2.-1.,0.,1.);
}

fn noise(p: vec3f) -> vec4f {
  return textureSampleLevel(field,repeatLinear,p,0.);
}
fn depth(t: f32) -> f32 {return mix(-2.46,6.18,t);}
fn vignette(u:f32) -> f32 {
  return smoothstep(.267,.463,u) * (1.-smoothstep(.584,.786,u));
}

@fragment fn fly(@builtin(position) px: vec4f) -> @location(0) vec4f {
  let u = frame.progress;
  let travel = smoothstep(.20,.824,u);
  let light = smoothstep(.275,.494,u)*(1.-smoothstep(.529,.724,u));
  let viewport = frame.size;
  let crop = min(viewport.y,viewport.x*1.18);
  let uv = px.xy/viewport;
  let p = (px.xy-.5*viewport)*vec2f(1,-1)/crop;
  let pulse = vignette(u);
  let focus = vec2f(.048*sin(5.1*travel-2.1),.036+.043*cos(5.9*travel-3.0));
  let camera = vec3f(.15*sin(4.*travel),.11*sin(6.*travel),depth(travel));
  let direction = normalize(vec3f(p-focus,.97-.18*pulse));
  let sun = normalize(vec3f(.09-.21*travel,.34,1.0));

  // The sky retains a rectilinear projection on portrait and ultrawide displays.
  let texSize = vec2f(textureDimensions(sky));
  let extent = viewport/texSize;
  let coord = .5 + (uv-.5)*extent/max(extent.x,extent.y);
  let farLight = textureSampleLevel(sky,repeatLinear,clamp(coord,vec2f(.001),vec2f(.999)),0.).rgb;
  let jitter = .13+.74*fract(52.982*fract(dot(floor(px.xy),vec2f(.06711056,.00583715))));
  let r = length(p-focus);
  let halo = exp(-5.3*r*r);
  var transmittance = 1.;
  var radiance = vec3f(0.);
  let dt = .195;
  let first = max(.18,(-.55-camera.z)/direction.z)+dt*jitter;
  // Keep flying through the density field even if the world underneath
  // needs several more frames. Never rewind the field on leaving the bank.
  let drift = vec3f(-.49,.185,-.26)*travel + vec3f(-.21,.08,1.48)*frame.wind;
  // Integrate extinction and incident sunlight front to back. The narrow
  // band in the middle stays clear long enough to follow the departing sword.
  for(var k=0; k<28; k++){
    let dist = first + f32(k)*dt;
    let w = camera+dist*direction;
    if(w.z>7.25 || transmittance<.019){break;}
    let gate = smoothstep(-.55,.73,w.z)*(1.-smoothstep(5.84,7.25,w.z));
    let near = smoothstep(.2,1.26,dist);
    let bend = vec2f(.22*cos(w.z*1.46+.8),.115*sin(w.z*1.8));
    let radial = length((w.xy-bend)*vec2f(.77,1.32));
    if(radial<.23){continue;}
    let pos = w+drift;
    let a = noise(pos*.294);
    let b = noise(pos.zxy*.993+vec3f(.13,.27,.38)+a.rrr*.24+drift.yzx*.32);
    let grain = mix(a.g,b.g,.72);
    let body = min(radial-1.60,.02) + (a.r-.548)*3.96 + (b.r-.5)*1.39 + (grain-.39)*.67;
    if (body < -.48) { continue; }
    let c = noise(pos.yzx*2.28+drift.yzx*.6+b.rrr*.24);
    let depthInBank = body + (c.r-.5)*.83;
    let density = gate * near * smoothstep(-.136,.245,depthInBank);
    if(density<.009){continue;}
    let litSide = noise((pos+sun*.235)*.294).r;
    let exposed = clamp(.5+4.8*(a.r-litSide)-depthInBank*.64+.61*(grain-.39)+.76*(c.r-.5),.0,1.);
    let scatter = .85*exposed+.15*halo;
    let shade = mix(vec3f(.113,.198,.292),vec3f(.573,.416,.34),.04+.24*light+.18*halo);
    let tint = mix(shade,vec3f(1.09,.973,.846),scatter);
    let fringe = pow(1.-density,2.)*(.20+.91*exposed);
    let local = tint+vec3f(1.,.695,.37)*fringe*(.58+.45*light);
    let extinction = 1.-exp(-density*dt*.50*pulse*pulse*(.28+.72*smoothstep(.1,.62,r)));
    radiance += local*extinction*transmittance;
    transmittance *= 1.-extinction;
  }
  // A changing aperture between the banks casts shafts coaxial with
  // the sun. The inner bloom is brief, without a full-screen white flash.
  let unit = (p-focus)/max(.001,r);
  let sweep = travel+.46*frame.wind;
  let beams = noise(vec3f(unit*.99+vec2f(.075,-.09)*sweep,.4*sweep+.07*r));
  let beams2 = noise(vec3f(unit*2.41+beams.rr*.3,sweep*.5+.085*r));
  let fan = smoothstep(.32,.78,beams.r*.74+beams2.r*.26);
  let horizon = vec2f(.83,.54);
  let tilt = dot(unit,horizon)+.23*(travel-.52)+.066*sin(1.55*frame.wind);
  let shaft = exp(-127.*tilt*tilt)*smoothstep(.08,.59,beams2.r);
  let streak = pow(abs(dot(unit,normalize(vec2f(1.,.49-.44*travel)))),26.);
  let breakSun = exp(-935.*(u-.50)*(u-.50));
  let rays = (fan*fan*.61+shaft*.44+streak*.84)*exp(-r*1.49)*(.25+.60*light+.27*breakSun)*pulse;
  let gold = vec3f(1.,.716,.319);
  let glow = halo*light*(.014+.26*breakSun*exp(-115.*r*r));
  let haze = (glow+.54*rays)*(.25+.75*transmittance);
  let coverage = 1.-transmittance*(1.-frame.cover);
  let beamAlpha = (1.-coverage)*min(.86,haze);
  let color = radiance + transmittance*farLight*frame.cover + gold*(haze*.68+beamAlpha);
  return vec4f(min(color,vec3f(coverage+beamAlpha)),coverage+beamAlpha);
}

// Motes occupy points in the same flight corridor. Project a short tail
// along their actual path, with a much faster sweep close to the camera.
fn rand(n:f32)->f32 { return fract(sin(n*79.153+1.347)*43758.545); }
struct Ember {
  @builtin(position) clip:vec4f,
  @location(0) q:vec2f,
  @location(1) power:f32,
};
@vertex fn mote(@builtin(vertex_index) vertex:u32,@builtin(instance_index) id:u32)->Ember {
  let i=f32(id);
  let u=frame.progress;
  let t=smoothstep(.20,.824,u);
  let lane = 8.9*rand(i+101.)-depth(t)-1.5*t-3.45*frame.wind;
  let z = lane-10.*floor((lane+3.)*.1);
  let angle=6.283185*rand(i+53.)+.34*t;
  let dir=vec2f(cos(angle),sin(angle));
  let side=vec2f(-dir.y,dir.x);
  let q=vec2f(f32(vertex&1u),f32(vertex>>1u))*2.-1.;
  let axis = (.21+1.78*rand(i+7.))/max(.21,z);
  let power = vignette(u)*smoothstep(.28,.95,z)*(1.-smoothstep(4.,6.9,z))*(.47+.67*rand(i+39.));
  let point = dir*axis+vec2f(.048*sin(5.1*t-2.1),.036+.043*cos(5.9*t-3.0));
  let widen = max(.0029,.0104/max(.74,z));
  let length = widen*(2.9+min(10.,axis*13.));
  let offset = dir*length*q.x+side*widen*q.y;
  let scale=min(frame.size.y,frame.size.x*1.18)/frame.size;
  return Ember(vec4f(2.*scale*(point+offset),0.,1.),q,power);
}
@fragment fn dust(input:Ember)->@location(0) vec4f {
  let d=dot(input.q,input.q);
  let core=exp(-18.*d);
  let aura=exp(-4.2*d);
  let a=input.power*(.35*aura+.65*core);
  return vec4f(mix(vec3f(1.,.68,.25),vec3f(1.,.99,.83),core)*a, a);
}
`;
