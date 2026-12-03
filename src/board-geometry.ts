import type { BoardLane, BoardLayout, Status } from './model';

export const laneWidth=232;
export const gutter=12;
export const firstRow=57;
export const rowHeight=78;
export const cardHeight=70;
export const minZoom=.30;
export const maxZoom=1.75;
export const laneOrder:Status[]=['todo','doing','done'];

export type Point={x:number;y:number};
export type Bounds={left:number;top:number;right:number;bottom:number};
export type Size={width:number;height:number};
export type LaneHeights=Record<Status,number>;

export const defaultLayout:BoardLayout={
  todo:{x:24,y:8,rotation:0},
  doing:{x:24+laneWidth+gutter,y:8,rotation:0},
  done:{x:24+(laneWidth+gutter)*2,y:8,rotation:0},
};

export function widenLegacyLayout(layout:BoardLayout):BoardLayout {
  const widened={...layout};
  laneOrder.forEach((status,i)=>{
    const lane=layout[status];
    if(lane.x===24+i*(204+gutter)&&lane.y===8&&lane.rotation===0){
      widened[status]=defaultLayout[status];
    }
  });
  return widened;
}

export function clamp(value:number,min:number,max:number) {
  'worklet';
  return Math.min(max,Math.max(min,value));
}

export function rotate(x:number,y:number,angle:number):Point {
  'worklet';
  const sin=Math.sin(angle),cos=Math.cos(angle);
  return {x:x*cos-y*sin,y:x*sin+y*cos};
}

export function toLane(x:number,y:number,lane:BoardLane,height:number):Point {
  'worklet';
  const centerX=laneWidth/2,centerY=height/2;
  const p=rotate(x-lane.x-centerX,y-lane.y-centerY,-lane.rotation);
  return {x:p.x+centerX,y:p.y+centerY};
}

export function fromLane(x:number,y:number,lane:BoardLane,height:number):Point {
  'worklet';
  const centerX=laneWidth/2,centerY=height/2;
  const p=rotate(x-centerX,y-centerY,lane.rotation);
  return {x:p.x+centerX+lane.x,y:p.y+centerY+lane.y};
}

export function boardBounds(layout:BoardLayout,heights:LaneHeights):Bounds {
  'worklet';
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const status of laneOrder){
    const lane=layout[status],height=heights[status];
    const cosine=Math.abs(Math.cos(lane.rotation)),sine=Math.abs(Math.sin(lane.rotation));
    const rx=(laneWidth*cosine+height*sine)/2,ry=(laneWidth*sine+height*cosine)/2;
    const centerX=lane.x+laneWidth/2,centerY=lane.y+height/2;
    left=Math.min(left,centerX-rx);
    top=Math.min(top,centerY-ry);
    right=Math.max(right,centerX+rx);
    bottom=Math.max(bottom,centerY+ry);
  }
  return {left:left-24,top:top-8,right:right+24,bottom:bottom+24};
}

export function cameraLimits(size:Size,bounds:Bounds,zoom:number):Bounds {
  'worklet';
  const startX=-bounds.left*zoom,endX=size.width-bounds.right*zoom;
  const startY=-bounds.top*zoom,endY=size.height-bounds.bottom*zoom;
  return {
    left:Math.min(startX,endX),
    right:startX<endX?startX+(endX-startX)/2:startX,
    top:Math.min(startY,endY),
    bottom:startY,
  };
}

export function constrainCamera(x:number,y:number,size:Size,bounds:Bounds,zoom:number):Point {
  'worklet';
  const limit=cameraLimits(size,bounds,zoom);
  const hasWidth=(bounds.right-bounds.left)*zoom>=size.width;
  return {x:hasWidth?clamp(x,limit.left,limit.right):limit.right,y:clamp(y,limit.top,limit.bottom)};
}

export function hitsBoardControl(x:number,y:number,layout:BoardLayout,heights:LaneHeights,counts:Record<Status,number>){
  'worklet';
  for(const status of laneOrder){
    const height=heights[status],p=toLane(x,y,layout[status],height);
    if(p.x<8||p.x>laneWidth-8)continue;
    if(status!=='done'&&p.y>=height-52&&p.y<=height-8)return true;
    if(p.y<firstRow)continue;
    const index=Math.floor((p.y-firstRow)/rowHeight);
    if(index<counts[status]&&p.y-firstRow-index*rowHeight<=cardHeight)return true;
  }
  return false;
}
