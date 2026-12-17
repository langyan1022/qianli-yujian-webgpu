import * as THREE from 'three/webgpu';

function vessel(profile, steps=14) {
  return new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)), steps);
}

// The pot, strainer and two tea bowls share one surface, with a foot ring
// and a line of tea slightly inside the rim rather than a capped cylinder.
function teaService(part) {
  return part((box,place) => {
    const wood=0x623d25, dark=0x39241c, glaze=0x597875, clay=0x8d5135;
    for (const x of [-.29,.29]) for (const z of [-.17,.17]) {
      box(.054,.637,.054,wood,x,.318,z);
      box(.065,.042,.065,dark,x,.028,z);
    }
    for (const sign of [-1,1]) {
      box(.58,.071,.027,dark,0,.577,sign*.17);
      box(.031,.071,.337,wood,sign*.29,.577,0);
      box(.03,.043,.338,wood,sign*.29,.19,0);
    }
    box(.59,.038,.038,dark,0,.19,0);
    for (const x of [-.24,0,.24]) box(.238,.057,.46,0x8e5a32,x,.64,0);
    for (const s of [-1,1]) box(.723,.027,.026,dark,0,.61,s*.205);

    const y=.669;
    place(vessel([[.054,0],[.071,.006],[.083,.048],[.069,.115],[.043,.141],[.044,.152],[.035,.153]]),
      clay,0,y,-.076);
    place(new THREE.TorusGeometry(.054,.011,5,13),clay,-.082,y+.071,-.077);
    place(new THREE.CylinderGeometry(.013,.029,.12,10),clay,.097,y+.097,-.077,0,0,-.85);
    place(vessel([[.051,0],[.045,.012],[.014,.02],[.01,.034],[.004,.038]]),
      dark,0,y+.151,-.076);
    for (const x of [-.18,.18]) {
      place(vessel([[.03,0],[.033,.01],[.063,.033],[.072,.072],[.067,.075],[.059,.042],[.03,.026]]),
        glaze,x,y,.09);
      place(new THREE.CircleGeometry(.061,14),0x8b5c24,x,y+.057,.09,-Math.PI/2);
      place(new THREE.TorusGeometry(.071,.0031,4,14),0xc9ba8e,x,y+.073,.09,Math.PI/2);
    }
    place(new THREE.CylinderGeometry(.046,.049,.116,11),0xad784a,-.26,y+.058,-.085);
    place(new THREE.CylinderGeometry(.05,.05,.018,11),dark,-.26,y+.121,-.085);
    for (let i=0;i<4;i++) box(.012,.008,.2,0xbaa078,.25+.015*i,y+.007,-.087,0,i*.08);
  });
}

function dryingTrays(part) {
  return part((box,place)=>{
    box(1.44,.044,.38,0x825332,0,-.028,0);
    for(const x of [-.34,.36]){
      place(vessel([[0,0],[.294,0],[.347,.049],[.35,.093],[.333,.093],[.328,.052],[.29,.018],[0,.018]],20),
        0xa87743,x,0,0);
      place(new THREE.TorusGeometry(.348,.013,5,24),0xd2a75e,x,.091,0,Math.PI/2);
      for(let i=0;i<14;i++) {
        const a=i*Math.PI/7;
        box(.013,.076,.016,0x775233,x+.344*Math.cos(a),.059,.344*Math.sin(a),0,-a);
      }
      for (let i=0;i<34;i++){
        const r=.048*Math.sqrt(i+.16),a=i*2.39996;
        const fruit=new THREE.SphereGeometry(.049,6,4);
        const px=x+r*Math.sin(a), pz=r*Math.cos(a);
        fruit.scale(.94,x>0?.88:.71,1.033);
        const hue=x>0?[0xc38735,0xe1af52,0xb3813e][i%3]:[0xa34827,0x993623,0x813322][i%3];
        const y=.062+Math.max(0,1-r/.258)*.074;
        place(fruit,hue,px,y,pz,Math.sin(i)*.26,a,Math.cos(a)*.24);
        place(new THREE.ConeGeometry(.022,.017,5),0x644424,px,y+.035,pz);
      }
    }
  });
}

export function teaHousehold(part,recipes) {
  const service={name:'tea-service', geometry:teaService(part), matrices:[]};
  const trays={name:'drying-fruit', geometry:dryingTrays(part), matrices:[]};
  recipes.push(service,trays);
  return (place,hut)=>{
    place(service,hut.teaX,hut.floor,1.85);
    if (hut.gallery) place(service,-.27,hut.gallery.y,hut.gallery.front-1.38);
    if (hut.garden.rack) place(trays,...hut.garden.rack);
  };
}
