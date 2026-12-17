// The morph texture, transform and tint share one row for each pedestrian.
// Preserve the rows of continuing walkers across a shift change, a camera
// cull or a switch to a nearby skinned actor. Keep the draw range dense.
// Only newcomers and survivors outside the new range have to move.
export class CrowdSlots {
  constructor(){
    this.previous=[];
    this.poses=[];
    this.order=[];
    this.queue=[];
  }
  stage(i,person,x,y,z,yaw,scale,moving){
    const row=this.poses[i]??={};
    row.person=person;
    row.x=x;
    row.y=y;
    row.z=z;
    row.yaw=yaw;
    row.scale=scale;
    row.moving=moving;
  }
  arrange(count){
    const {previous,poses,order,queue}=this;
    order.length=count;
    order.fill(null);
    let n=0;
    for(let i=0;i<count;i++){
      const row=poses[i],p=row.person,k=p._crowdSlot;
      if(k<count&&previous[k]===p)order[k]=row;
      else queue[n++]=row;
    }
    let head=0;
    for(let i=0;i<count;i++){
      const row=order[i]??=queue[head++];
      const person=row.person;
      person._crowdSlot=i;
      previous[i]=person;
    }
    previous.length=count;
    return order;
  }
}
