import * as THREE from 'three/webgpu';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { carve, copies, grey, granite, pale, warm, deep } from '../world/river-craft.js';

// Original carving in low relief. A water horse leaps between two cranes.
// Curves and raised lines are in metres in the stone's own XY plane.
const rim=0xaca795,lit=0xc8c1ab,greyBlue=0x83867d,hollow=0x605e55;

function carving(){
  return carve(({put,oval})=>{
    function relief(points,color,z,thickness,bevel=.014){
      const shape=new THREE.Shape();
      shape.moveTo(...points[0]);
      for(let i=1;i<points.length;i++){
        const p=points[i];
        if(p.length===2)shape.lineTo(...p);
        else if(p.length===4)shape.quadraticCurveTo(...p);
        else shape.bezierCurveTo(...p);
      }
      shape.closePath();
      const stone=new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelSize:bevel,
        bevelThickness:bevel,bevelSegments:1,curveSegments:6});
      put(mergeVertices(stone),color,0,0,z);
    }
    function scroll(points,color,radius,z,n=12){
      const curve=new THREE.CatmullRomCurve3(points.map(([x,y])=>new THREE.Vector3(x,y,z)));
      put(new THREE.TubeGeometry(curve,n,radius,5,false),color,0,0,0);
    }
    // Flaring fetlocks and bent hocks. The far pair sits lower in the slab.
    relief([[-.98,.14],[-1.18,.24,-1.44,.19],[-1.87,.52],[-2.02,.47],[-1.85,.33],
      [-1.47,.026],[-1.08,-.097],[-.72,-.181]],rim,.002,.039);
    relief([[.286,.21],[.894,.223],[1.17,.046],[1.253,-.317],[1.19,-.465],
      [1.315,-.482],[1.41,-.313],[1.274,.189],[.991,.392],[.517,.394]],rim,.002,.042);
    // Wind-tossed tail, chest and head, ears pricked forward.
    for(let i=0;i<4;i++){
      const h=.087*i;
      scroll([[-.859,.183],[-1.148,.58-h],[-1.503,.736-h],[-1.86,.703-h*.7],
        [-2.077,.785-h*.42],[-2.17,.735-h*.36]],i%2?granite:rim,.047-i*.003,.042,17);
    }
    relief([[-1.061,.154],[-1.03,.37,-.811,.403,-.499,.31],[-.218,.217,.12,.224,.306,.42],
      [.568,.765,.667,.881,.96,.824],[1.011,1.011],[1.053,.825],[1.233,.908],[1.147,.773],
      [1.282,.68,1.37,.446,1.549,.399],[1.561,.305],[1.481,.234],[1.342,.264],
      [1.227,.421,1.124,.316,.964,.483],[.897,.462,.938,.172,.758,-.017],
      [.528,-.249,.105,-.229,-.175,-.113],[-.429,-.022,-.626,-.245,-.886,-.139],
      [-1.032,-.11,-1.119,.013,-1.061,.154]],rim,.031,.058,.033);
    // Foreleg and the visible rear leg go over the body at the shoulder.
    relief([[.404,.14],[.443,.019,.735,.042,.804,.178],[1.117,.123],
      [1.179,.003],[.901,-.369],[.93,-.495],[.806,-.575],[.732,-.492],[.796,-.346],
      [.968,-.05],[.648,-.095],[.459,-.124,.328,-.033,.34,.085]],lit,.092,.032);
    relief([[-.708,.264],[-.96,.202,-.989,-.102,-1.13,-.176],[-1.51,-.138],
      [-1.863,-.321],[-1.925,-.45],[-1.743,-.459],[-1.682,-.333],[-1.473,-.283],
      [-1.078,-.393],[-.807,-.194],[-.402,-.101,-.57,.21,-.708,.264]],lit,.092,.03);
    oval(.037,.029,.026,hollow,1.124,.634,.122,0,8);
    oval(.023,.016,.014,hollow,1.475,.342,.106,0,8);
    scroll([[1.04,.558],[1.079,.512],[1.215,.471],[1.367,.354]],warm,.012,.104);
    for(let j=0;j<5;j++){
      const k=j*.085;
      scroll([[.888-k,.823-k*.61],[.697-k,.895-k*.856],[.532-k,.845-k],
        [.404-k,.861-k*1.11]],j%2?rim:warm,.038,.075,8);
    }
    scroll([[.871,.674],[.678,.536],[.617,.317],[.48,.245],[.312,.252]],lit,.024,.116);
    scroll([[-.477,.166],[-.218,.059],[.107,.077],[.292,.162]],greyBlue,.018,.106);
    for(let i=0;i<3;i++){
      const y=.133*i;
      scroll([[-.28,.16+y],[-.507,.37+y],[-.713,.471+y],[-.944,.513+y]],lit,.031,.106,10);
    }
    function crane(x,y,s,wing){
      function pt(u,v){return [x+u*s,y+v];}
      const line=(a,r,z,tint)=>scroll(a.map(q=>pt(...q)),tint,r,z,11);
      oval(.308,.137,.078,rim,x,y,.075,.139*s,12);
      line([[.114,.049],[.221,.092],[.255,.248],[.417,.366],[.586,.352]],.045,.086,lit);
      oval(.086,.062,.046,lit,...pt(.575,.357),.092,0,8);
      oval(.018,.018,.016,hollow,...pt(.605,.376),.138,0,7);
      relief([pt(.621,.376),pt(.966,.341),pt(.614,.319)],warm,.068,.042,.008);
      for(const k of [-1,1])line([[-.164,-.038],[-.434,-.112+.031*k],[-.769,-.18+.048*k],[-.947,-.206+.055*k]],.017,.046,rim);
      for(const d of [-1,1]){
        for(let j=0;j<5;j++){
          const q=j*.076, lift=d*wing;
          line([[.092-q*.4,.017],[-.042-q,lift*(.287-.285*q)],[-.22-q,lift*(.389+.203*q)],
            [-.303-q*1.37,lift*(.625-q*.541)]],.044-.004*j,.136-j*.012,j%2?rim:lit);
        }
      }
    }
    crane(-2.683,-.074,1,.871);
    crane(2.661,.159,-1,1.147);
    // Waves, curled clouds and the long, pointed ends of the cloud bands.
    function cloud(x,y,k,s){
      const pts=[[.065,0],[.073,.077],[-.044,.086],[-.148,.006],[-.099,-.154],
        [.173,-.185],[.296,-.061],[.553,-.013],[.799,-.135],[1.27,-.128]];
      for(const a of [0,1]){
        const line=pts.map(([u,v])=>[x+u*k*s,y+v*k-.109*a*k]);
        scroll(line,a?greyBlue:rim,k*(a?.038:.05),a?.021:.036,23);
      }
    }
    for(const [x,y,k,s] of [[-3.33,.796,.815,1],[1.672,.82,.64,1],[3.212,-.582,.842,-1],
      [-3.37,-.671,.714,1],[-.252,-.35,.747,1],[1.625,-.28,.439,1],[-.566,.97,.426,1]])cloud(x,y,k,s);
    for(let i=-3;i<=3;i++){
      const q=i*.993;
      scroll([[q-.632,-.919],[q-.233,-.858],[q+.014,-.679],[q+.196,-.713],[q+.116,-.814],[q+.03,-.773]],lit,.041,.035,16);
      scroll([[q-.23,-.958],[q+.016,-.901],[q+.351,-.771],[q+.574,-.814]],greyBlue,.031,.034,10);
    }
  });
}

// Align the carved face to the changing river width. Panels stand in
// front of the embankment rather than projecting onto the bridge deck.
export function mountFriezes(root,groundAt,stone){
  const backing=carve(({block,box})=>{
    box(7.57,2.78,1.11,deep,0,0,-.566);
    for(let i=-3;i<=3;i++)for(let j=-1;j<=1;j++){
      const tint=[0x716e62,0x737063,0x68685d,0x727061][(i*7+j+25)%4];
      block(2.486,.305,.079,tint,j*2.493,i*.311,-.043,.012);
    }
    for(const s of [-1,1]){
      block(7.491,.15,1.362,s<0?grey:pale,0,1.344*s,-.531,.027);
      block(7.491,.111,.232,granite,0,1.168*s,-.046,.023);
      box(7.479,.023,.036,warm,0,1.214*s,.08);
      block(.082,2.27,.166,granite,s*3.702,0,.013,.024);
    }
  });
  const rows=[];
  for(const bank of [-1,1]){
    const edge=x=>groundAt.bianRiverCenterZ(x)+bank*(groundAt.bianRiverHalfWAt(x)-.76);
    for(const dir of [-1,1])for(let i=0;i<3;i++){
      const x=dir*(30.1+7.51*i);
      const angle=Math.atan2(edge(x+3.76)-edge(x-3.76),7.52);
      rows.push([x,1.553,edge(x),(bank>0?Math.PI:0)-angle]);
    }
  }
  copies(root,'zhouqiao-faced-bank',backing,stone,rows);
  return copies(root,'zhouqiao-cranes-and-water-horses',carving(),stone,rows,false);
}
