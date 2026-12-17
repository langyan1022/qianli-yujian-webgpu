import * as T from 'three/webgpu';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';

const {sin,cos,PI}=Math;
export const deskOffset=.867, paperTop=.879, columnSpacing=.077, rowSpacing=.076;
const width=.964,depth=.603;
// The writing side faces the sitter. From the bench the right hand edge
// lies on local -X and the top of a column is on the far side (+Z).
const pages=[
  ['汴河春汛記','東風解凍冰初泮','新水沿堤入故渠','兩岸垂楊纔試綠','一篙春雨過虹橋','行舟未歇催津吏','市鼓將鳴啟水關','更遣小船巡淺瀨','莫教新漲損桑田'],
  ['禁中夜直','漏箭初移月上廊','遠聞更鼓隔宮牆','簾前小吏添新燭','案上雲箋帶墨香','細雨欲來風滿殿','流螢飛處露凝裳','晨鐘未動朱門靜','一樹梧桐半影涼'],
  ['江山圖跋','青峰倒映一溪明','渡口輕煙繞古城','石磴穿林通野寺','竹籬臨水有人耕','舟中客指雲邊路','亭外松留雨後聲','展卷不知春已暮','萬家燈火入神京'],
];

const stamps={yujin:'玉津池記',yichun:'宜春花簿',ruisheng:'瑞聖禾記',cups:'十千酒庫',ford:'河橋東櫃',register:'軍巡鋪記',home0:'臨池觀魚',home1:'寄友小箋',home2:'庭前花事',music:'教坊之印',pan:'潘樓西櫃',peach:'碧桃軒印',tune:'汴水樂樓'};
const records={
  yujin:['玉津園池簿','南風昨夜動新荷','圓池花開十有三','方池葉密魚成隊','池西疏水宜趁早','勿令新泥壅石渠','門外麥畦青已齊','園丁兩人修竹架','薄暮歸時記水痕'],
  yichun:['宜春苑花簿','清晨揀取初開朵','紅紫分栽各一畦','雨足停澆三兩日','花高重處添扶枝','東棚已備青瓷瓶','剪下長枝先入水','留得含苞明日用','落英掃向竹根邊'],
  ruisheng:['瑞聖園穀簿','北畦新麥正宜收','曉露未晞莫動鐮','束麥隨行排兩列','運來棚下待初晴','西廂竹斗重看過','細揀飽實留來種','日斜收起庭前席','倉門已下記分明'],
  cups:['十千腳店簿','早過渡船客三人','炊餅六枚湯兩盞','柳下停車留草料','午收東岸清酒甕','酒帘破處須添綫','留座西窗待船家','晚還木桶與米行','燈前記取明朝賬'],
  ford:['河橋酒肆帳','虹橋腳下繫客舟','新炊粳米兩大甑','青瓷茶盞取十雙','南岸人來賒酒錢','歸時送甕向東莊','北來挑夫寄空籃','豆腐小蔥明日取','收燈莫忘掩柴門'],
  register:['巡鋪日錄','今晨天晴風微','出班巡過諸巷','水缸三隻已滿','木桶十隻俱全','長梯二架修訖','新索三盤收存','昏時換班登樓','明日再點物件'],
  home0:['池上小記','方池昨夜初生水','錦鱗成隊避荷心','隔牆人語驚棲鷺','小閣閒窗聞落子','一片桐陰過短橋','茶熟不知春欲去','歸來燈下理殘書','明日開門待故人'],
  home1:['寄友書','昨蒙惠賜新茶','封題尚有山間雨','今以小箋邀故人','巳時相候在前堂','若聽池頭棋子響','便穿月洞過橋來','晚間將有清歌會','好趁河燈一道歸'],
  home2:['庭花譜','庭前新種數枝花','杏白桃紅次第開','丹粉著時宜稍淡','春光欲盡更須留','檻外有蜂尋舊路','窗前無事試新絲','今朝方繡雙重瓣','待到秋深補一枝'],
  pan:['潘樓交割單','今晨收得錢三貫','珠花兩支交北客','玉環留樣待來船','犀角梳兒送鄭家','桃枝簪子憑單取','午後重秤碎銀兩','手留副本與東櫃','燈下相核方可歸'],
  peach:['碧桃軒畫記','新得桃枝雙鳥圖','一雙並立不驚人','茜絲織就淺黃綾','春日裝成待客評','留取西窗燈一盞','細看鵝黃柳色新','捲起尚餘香篆暖','莫教小雨濕羅紋'],
  tune:['水調歌頭曲簿','今夕小曲題歸舟','笛先三疊喚船來','簾卷清風入畫樓','兩弦相應過汀洲','船頭分火燈初起','末段宜輕不宜急','待到聲收方下簾','樓中明夜再相逢'],
  music:['隔水聽春','宣徽梨園曲目','水榭陳樂','橫笛一人','琵琶一人','筝鼓各一人','水袖四人','正殿合奏','鐘磬與雙琴'],
  river:['汴河堤岸簿','橋西柳岸舊石缺','里人請補三十步','勘得土脈尚堅實','雨後水痕高二尺','已令河工先護岸','計日修完報本府','往來舟楫勿留滯','仍錄原圖付案房'],
  registry:['里巷簿','永寧坊東巷五戶','西巷四戶俱在籍','南街酒坊有新屋','屋後臨河一小園','北陌茶商今移居','攜家徙入新橋里','東隣西舍同書押','錄訖收存備覆看'],
  inventory:['案牘目錄','橋梁簿冊凡三卷','市肆圖籍第二函','城南舟戶共兩案','街巷修治自春分','舊簿已補闕文訖','新圖別貯東廊架','出納皆令書姓名','歲終點檢如前式'],
};

function sheet(columns,stamp){
  const canvas=document.createElement('canvas');
  canvas.width=1024;
  canvas.height=640;
  const ctx=canvas.getContext('2d');
  const shade=ctx.createLinearGradient(0,0,1024,0);
  shade.addColorStop(0,'#ab8f68');
  shade.addColorStop(.068,'#e1c89e');
  shade.addColorStop(.71,'#ebd8b0');
  shade.addColorStop(.951,'#e2cba2');
  shade.addColorStop(1,'#a28761');
  ctx.fillStyle=shade;
  ctx.fillRect(0,0,1024,640);
  ctx.fillStyle='rgba(80,58,34,.054)';
  for(let i=0;i<8000;i++)ctx.fillRect((i*263.71)%1024,(i*i*113.28)%640,1+(i%9)*.313,.84);
  ctx.strokeStyle='rgba(149,68,44,.348)';
  ctx.lineWidth=1.44;
  ctx.strokeRect(59,24,906,592);
  ctx.strokeRect(54,19,916,602);
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  const step=1024*columnSpacing/width;
  for(let i=0;i<11;i++){
    const x=512+(5-i)*step;
    if(i<10)ctx.strokeRect(x-step*.5,24,.1,592);
    const col=columns[i]??'';
    ctx.font=(i===0?'bold 65':'62')+'px "STKaiti","KaiTi","Kaiti SC",serif';
    for(let j=0;j<col.length;j++){
      const a=1+i*1.631+j*2.615;
      ctx.save();
      ctx.translate(x+2*cos(a),322+(j-3)*640*rowSpacing/depth+2*sin(a));
      ctx.scale(1+.064*cos(a),1+.062*sin(a));
      ctx.rotate(.061*sin(a*2));
      ctx.fillStyle='rgba(48,35,21,'+(.849+.097*sin(a))+')';
      ctx.fillText(col[j],0,0);
      ctx.restore();
    }
  }
  ctx.translate(130,502);
  ctx.rotate(-PI*.021);
  ctx.strokeStyle='#9e3c27';
  ctx.lineWidth=5;
  ctx.strokeRect(-36,-36,72,72);
  ctx.fillStyle='#a54129';
  ctx.font='bold 29px KaiTi,serif';
  for(const [j,char] of Array.from(stamp??'秘閣校閱').entries())ctx.fillText(char,j<2?16:-16,j%2?16:-16);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=8;
  return map;
}

export function manuscripts(light){
  const materials=[];
  const geometry=new T.PlaneGeometry(width,depth).rotateX(-PI/2).rotateY(PI);
  return (entry,list,variant)=>{
    if(!list.length)return;
    const index=typeof variant==='string'?variant:variant%pages.length;
    if(!materials[index]){
      const material=new SongStandardNodeMaterial({color:0xfff6e8,roughness:.923});
      material.name='palace-ink-on-paper';
      if(typeof document!=='undefined')material.map=sheet(records[index]??pages[index],stamps[index]);
      light?.light(material,{shade:.16,spill:1.27});
      materials[index]=material;
    }
    const mesh=new T.InstancedMesh(geometry,materials[index],list.length);
    mesh.name='palace-manuscripts';
    mesh.userData.roomPiece=true;
    mesh.receiveShadow=true;
    for(const [i,pose] of list.entries())mesh.setMatrixAt(i,pose);
    mesh.computeBoundingSphere();
    entry.add(mesh);
  };
}
