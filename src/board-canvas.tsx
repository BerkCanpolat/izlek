import { memo, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, FadeIn, LinearTransition, useAnimatedReaction, useAnimatedStyle, useSharedValue,
  withDecay, withSpring, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import {
  boardBounds, cameraLimits, cardHeight, clamp, constrainCamera, defaultLayout, firstRow, fromLane, hitsBoardControl,
  laneOrder, laneWidth, maxZoom, minZoom, rotate, rowHeight, toLane, type LaneHeights, type Size,
} from './board-geometry';
import { fromDay, shortDate, type BoardLabels, type BoardLayout, type Status, type Task } from './model';
import { Action, Box, C, Hit, I, Line, PushWarning, StateMark, T, TagRow, useDesign } from './ui';

type Cards=Record<Status,Task[]>;
type LaneIds=Record<Status,string[]>;
type Drop=(id:string,status:Status,beforeId?:string)=>void;
type Camera={
  x:SharedValue<number>;
  y:SharedValue<number>;
  zoom:SharedValue<number>;
  size:SharedValue<Size>;
};
type Scene={
  camera:Camera;
  layout:SharedValue<BoardLayout>;
  heights:SharedValue<LaneHeights>;
  draggingLane:SharedValue<Status|null>;
  pan:ReturnType<typeof Gesture.Pan>;
};
const worldInset=2048;
const worldWidth=worldInset+6400;
const cardWidth=laneWidth-16;
const toolbarHeight=50;

function placeCamera(camera:Camera,layout:BoardLayout,heights:LaneHeights,x:number,y:number,zoom:number,animate=false){
  'worklet';
  const point=constrainCamera(x,y,camera.size.value,boardBounds(layout,heights),zoom);
  camera.x.value=animate?withTiming(point.x,{duration:175}):point.x;
  camera.y.value=animate?withTiming(point.y,{duration:175}):point.y;
  camera.zoom.value=animate?withTiming(zoom,{duration:175}):zoom;
}

function fitBoard(camera:Camera,layout:BoardLayout,heights:LaneHeights,animate=true){
  'worklet';
  const bounds=boardBounds(layout,heights),size=camera.size.value;
  const zoom=clamp(Math.min(size.width/(bounds.right-bounds.left),size.height/(bounds.bottom-bounds.top)),minZoom,1);
  const x=(size.width-(bounds.right+bounds.left)*zoom)/2;
  const y=(size.height-(bounds.bottom+bounds.top)*zoom)/2;
  placeCamera(camera,layout,heights,x,y,zoom,animate);
}

function ZoomToolbar({zoom,onZoom,onFit,editing,onReset,onRename}:{
  zoom:SharedValue<number>;onZoom:(factor:number)=>void;onFit:()=>void;editing:boolean;onReset:()=>void;onRename:()=>void;
}){
  const [percent,setPercent]=useState(100);
  useAnimatedReaction(()=>Math.round(zoom.value*100),(next,previous)=>{
    if(next!==previous)scheduleOnRN(setPercent,next);
  });
  if(editing)return <>
    <Hit x={24} y={4} w={155} h={42} label="Sütun adlarını düzenle" action={onRename}>
      <I x={11} y={21} name="edit" size={16} col={C.soft}/>
      <T x={26} w={120} y={26} size={12} weight="medium" col={C.soft}>Sütun adları</T>
    </Hit>
    <Hit x={264} y={4} w={112} h={42} label="Pano düzenini sıfırla" action={onReset}>
      <T x={0} w={112} y={26} align="right" size={12} weight="medium" col={C.soft}>Düzeni sıfırla</T>
    </Hit>
  </>;
  return <>
    <Hit x={24} y={4} w={112} h={42} label="Tüm sütunları ekrana sığdır" action={onFit}>
      <I x={11} y={21} name="grid" size={16} col={C.soft}/>
      <T x={26} y={25} w={86} size={12} weight="medium" col={C.soft}>Tümünü gör</T>
    </Hit>
    <Box x={232} y={6} w={144} h={36} r={8} fill={C.surface} stroke={C.line}/>
    <Hit x={232} y={3} w={45} h={43} label="Panoyu uzaklaştır" action={()=>onZoom(1/1.23)}>
      <T x={0} w={45} y={28} align="center" size={19} col={C.soft}>−</T>
    </Hit>
    <T x={277} y={29} w={54} align="center" size={11} weight="mono" col={C.soft}>%{percent}</T>
    <Hit x={331} y={3} w={45} h={43} label="Panoyu yakınlaştır" action={()=>onZoom(1.23)}>
      <I x={22} y={21} name="plus" size={16} col={C.soft}/>
    </Hit>
  </>;
}

const BoardGrid=memo(function BoardGrid(){
  const {unit}=useDesign();
  const pitch=unit(19);
  return <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,styles.grid]}>
    <Svg width="100%" height="100%">
      <Defs>
        <Pattern id="board-dots" width={pitch} height={pitch} patternUnits="userSpaceOnUse">
          <Circle cx={pitch/2} cy={pitch/2} r={unit(.7)} fill="#565656" opacity={.64}/>
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#board-dots)"/>
    </Svg>
  </View>;
});

export function BoardCanvas({
  cards,initialLayout,labels,editing,top,safeTop,safeBottom,navigationHeight,focused,focusProgress,onToggleFocus,onRename,add,open,drop,save,
}:{
  cards:Cards;initialLayout?:BoardLayout;labels:BoardLabels;editing:boolean;top:number;safeTop:number;safeBottom:number;
  navigationHeight:number;focused:boolean;focusProgress:SharedValue<number>;onToggleFocus:()=>void;onRename:()=>void;
  add:(status:Status)=>void;open:(id:string)=>void;drop:Drop;save:(layout:BoardLayout)=>void;
}){
  const {unit,scale}=useDesign();
  const offsetX=useSharedValue(0),offsetY=useSharedValue(0),zoom=useSharedValue(1);
  const size=useSharedValue<Size>({width:400,height:360});
  const surface=useSharedValue<Size>({width:400,height:0});
  const hasMeasured=useSharedValue(false);
  const normalBottom=navigationHeight+toolbarHeight;
  const camera=useMemo(()=>({x:offsetX,y:offsetY,zoom,size}),[offsetX,offsetY,zoom,size]);
  const layout=useSharedValue(initialLayout??defaultLayout);
  const draggingLane=useSharedValue<Status|null>(null);
  const laneHeights=useMemo<LaneHeights>(()=>({
    todo:firstRow+Math.max(1,cards.todo.length)*rowHeight+57,
    doing:firstRow+Math.max(1,cards.doing.length)*rowHeight+57,
    done:firstRow+Math.max(1,cards.done.length)*rowHeight+12,
  }),[cards.todo.length,cards.doing.length,cards.done.length]);
  const heights=useSharedValue(laneHeights);
  const panStart=useSharedValue({x:0,y:0});
  const pinchStart=useSharedValue({x:0,y:0,zoom:1});
  const pinching=useSharedValue(false);
  const customized=!!initialLayout&&laneOrder.some(status=>{
    const lane=initialLayout[status],original=defaultLayout[status];
    return lane.x!==original.x||lane.y!==original.y||lane.rotation!==0;
  });
  const counts=useMemo(()=>({todo:cards.todo.length,doing:cards.doing.length,done:cards.done.length}),
    [cards.todo.length,cards.doing.length,cards.done.length]);
  const viewportInsets=useAnimatedStyle(()=>({
    top:(top+(safeTop-top)*focusProgress.value)*scale,
    bottom:(normalBottom+(safeBottom-normalBottom)*focusProgress.value)*scale,
  }));
  const toolbarMotion=useAnimatedStyle(()=>({
    transform:[{translateY:normalBottom*scale*focusProgress.value}],
    opacity:1-focusProgress.value,
  }));
  useAnimatedReaction(()=>{
    const frame=surface.value,focus=focusProgress.value;
    const insets=top+normalBottom+(safeTop+safeBottom-top-normalBottom)*focus;
    return {width:frame.width,height:Math.max(0,frame.height-insets)};
  },(next,previous)=>{
    if(next.height<=0||(previous?.width===next.width&&previous.height===next.height))return;
    size.value=next;
    if(!hasMeasured.value){
      hasMeasured.value=true;
      if(customized){fitBoard(camera,layout.value,heights.value,false);return;}
    }
    const position=constrainCamera(offsetX.value,offsetY.value,next,boardBounds(layout.value,heights.value),zoom.value);
    if(position.x!==offsetX.value)offsetX.value=position.x;
    if(position.y!==offsetY.value)offsetY.value=position.y;
  });

  useEffect(()=>{
    scheduleOnUI(()=>{
      'worklet';
      heights.value=laneHeights;
      if(!editing)placeCamera(camera,layout.value,heights.value,offsetX.value,offsetY.value,zoom.value);
    });
  },[laneHeights,editing,camera,heights,layout,offsetX,offsetY,zoom]);

  const pan=useMemo(()=>Gesture.Pan().maxPointers(1).minDistance(9)
    .onStart(()=>{
      cancelAnimation(offsetX);
      cancelAnimation(offsetY);
      cancelAnimation(zoom);
      panStart.value={x:offsetX.value,y:offsetY.value};
    })
    .onUpdate(event=>{
      if(pinching.value||event.numberOfPointers!==1||draggingLane.value)return;
      const point=constrainCamera(panStart.value.x+event.translationX/scale,
        panStart.value.y+event.translationY/scale,size.value,boardBounds(layout.value,heights.value),zoom.value);
      offsetX.value=point.x;
      offsetY.value=point.y;
    })
    .onEnd(event=>{
      if(pinching.value||event.numberOfPointers>1||draggingLane.value)return;
      const bounds=boardBounds(layout.value,heights.value);
      const limit=cameraLimits(size.value,bounds,zoom.value);
      if((bounds.right-bounds.left)*zoom.value>size.value.width){
        offsetX.value=withDecay({velocity:event.velocityX/scale,clamp:[limit.left,limit.right]});
      }
      if(limit.top<limit.bottom)offsetY.value=withDecay({velocity:event.velocityY/scale,clamp:[limit.top,limit.bottom]});
    }),[draggingLane,heights,layout,offsetX,offsetY,panStart,pinching,scale,size,zoom]);
  const pinch=Gesture.Pinch().enabled(!editing)
    .onStart(event=>{
      cancelAnimation(offsetX);
      cancelAnimation(offsetY);
      cancelAnimation(zoom);
      pinching.value=true;
      pinchStart.value={x:(event.focalX/scale-offsetX.value)/zoom.value,
        y:(event.focalY/scale-offsetY.value)/zoom.value,zoom:zoom.value};
    })
    .onUpdate(event=>{
      const start=pinchStart.value;
      const next=clamp(start.zoom*event.scale,minZoom,maxZoom);
      placeCamera(camera,layout.value,heights.value,event.focalX/scale-start.x*next,event.focalY/scale-start.y*next,next);
    })
    .onFinalize(()=>{pinching.value=false;});
  const blankTap=Gesture.Tap().maxDistance(7).maxDuration(240)
    .onTouchesDown((event,manager)=>{
      const touch=event.allTouches[0];
      if(!touch||event.numberOfTouches!==1){manager.fail();return;}
      if(editing)return;
      const x=(touch.x/scale-offsetX.value)/zoom.value;
      const y=(touch.y/scale-offsetY.value)/zoom.value;
      if(hitsBoardControl(x,y,layout.value,heights.value,counts))manager.fail();
    })
    .onEnd((_,success)=>{if(success)scheduleOnRN(onToggleFocus);});
  const cameraTransform=useAnimatedStyle(()=>({
    transform:[{translateX:(offsetX.value-worldInset*zoom.value)*scale},{translateY:(offsetY.value-worldInset*zoom.value)*scale},{scale:zoom.value}],
  }));
  const scene:Scene=useMemo(()=>({camera,layout,heights,draggingLane,pan}),[camera,layout,heights,draggingLane,pan]);
  const laneIds=useMemo<LaneIds>(()=>({
    todo:cards.todo.map(t=>t.id),doing:cards.doing.map(t=>t.id),done:cards.done.map(t=>t.id),
  }),[cards]);
  const maxHeight=Math.max(laneHeights.todo,laneHeights.doing,laneHeights.done);

  function fit(){
    scheduleOnUI(()=>{
      'worklet';
      fitBoard(camera,layout.value,heights.value);
    });
  }
  function zoomBy(factor:number){
    scheduleOnUI(()=>{
      'worklet';
      const next=clamp(zoom.value*factor,minZoom,maxZoom),ratio=next/zoom.value;
      const centerX=size.value.width/2,centerY=size.value.height/2;
      placeCamera(camera,layout.value,heights.value,
        centerX+(offsetX.value-centerX)*ratio,centerY+(offsetY.value-centerY)*ratio,next,true);
    });
  }
  function reset(){
    scheduleOnUI(()=>{
      'worklet';
      layout.value=defaultLayout;
      placeCamera(camera,defaultLayout,heights.value,0,0,1,true);
    });
    save(defaultLayout);
  }

  return <View style={StyleSheet.absoluteFill} pointerEvents="box-none" onLayout={event=>{
    const {width,height}=event.nativeEvent.layout;
    surface.value={width:width/scale,height:height/scale};
  }}>
    <Animated.View style={[styles.viewport,viewportInsets]}>
      <BoardGrid/>
      <GestureDetector gesture={Gesture.Simultaneous(pan,pinch,blankTap)}>
        <Animated.View collapsable={false} style={StyleSheet.absoluteFill}>
          <Animated.View style={[styles.world,{width:unit(worldWidth),height:unit(worldInset+4400+maxHeight)},cameraTransform]}>
            {laneOrder.map(status=><Lane key={status} status={status} label={labels[status]} scene={scene} cards={cards}
              height={laneHeights[status]} laneIds={laneIds} editing={editing} add={add} open={open} drop={drop} save={save}/>)}
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </Animated.View>
    <Animated.View style={[styles.toolbar,{height:unit(toolbarHeight),bottom:unit(navigationHeight)},toolbarMotion]}
      pointerEvents={focused?'none':'auto'} accessibilityElementsHidden={focused}
      importantForAccessibility={focused?'no-hide-descendants':'auto'}>
      <Line x={0} end={400} y={0}/>
      <ZoomToolbar zoom={zoom} editing={editing} onZoom={zoomBy} onFit={fit} onReset={reset} onRename={onRename}/>
    </Animated.View>
  </View>;
}

function Lane({scene,status,label,height,cards,laneIds,editing,open,add,drop,save}:{
  scene:Scene;status:Status;label:string;height:number;cards:Cards;laneIds:LaneIds;editing:boolean;open:(id:string)=>void;add:(status:Status)=>void;
  drop:Drop;save:(layout:BoardLayout)=>void;
}){
  const {unit,scale}=useDesign();
  const {camera,layout,heights,draggingLane,pan}=scene;
  const [range,setRange]=useState({first:0,last:15});
  const start=useSharedValue(defaultLayout[status]),startAngle=useSharedValue(0);
  const moving=useSharedValue(false),rotating=useSharedValue(false);
  const touched=useSharedValue(false);

  function finishEdit(){
    'worklet';
    if(touched.value&&!moving.value&&!rotating.value){
      touched.value=false;
      draggingLane.value=null;
      scheduleOnRN(save,layout.value);
    }
  }
  const move=Gesture.Pan().enabled(editing).minPointers(2).maxPointers(2).averageTouches(true).minDistance(4)
    .onStart(()=>{
      start.value=layout.value[status];
      moving.value=true;
      draggingLane.value=status;
      cancelAnimation(camera.x);
      cancelAnimation(camera.y);
    })
    .onUpdate(event=>{
      const unitScale=scale*camera.zoom.value;
      const lane=layout.value[status];
      touched.value=true;
      layout.value={...layout.value,[status]:{...lane,
        x:clamp(start.value.x+event.translationX/unitScale,-2020,6080),
        y:clamp(start.value.y+event.translationY/unitScale,-2020,4200)}};
    })
    .onFinalize(()=>{
      moving.value=false;
      finishEdit();
      if(!rotating.value)draggingLane.value=null;
    });
  const rotation=Gesture.Rotation().enabled(editing)
    .onStart(()=>{
      startAngle.value=layout.value[status].rotation;
      rotating.value=true;
      draggingLane.value=status;
      cancelAnimation(camera.x);
      cancelAnimation(camera.y);
    })
    .onUpdate(event=>{
      const lane=layout.value[status];
      touched.value=true;
      layout.value={...layout.value,[status]:{...lane,rotation:(startAngle.value+event.rotation)%(2*Math.PI)}};
    })
    .onFinalize(()=>{
      rotating.value=false;
      finishEdit();
      if(!moving.value)draggingLane.value=null;
    });
  const transform=useAnimatedStyle(()=>{
    const lane=layout.value[status];
    return {
      zIndex:draggingLane.value===status?10:0,
      transform:[{translateX:lane.x*scale},{translateY:lane.y*scale},{rotateZ:lane.rotation+'rad'}],
    };
  });

  useAnimatedReaction(()=>{
    const lane=layout.value[status],s=camera.size.value,z=camera.zoom.value;
    const x=-camera.x.value/z,y=-camera.y.value/z,w=s.width/z,h=s.height/z;
    const p1=toLane(x,y,lane,height),p2=toLane(x+w,y,lane,height);
    const p3=toLane(x,y+h,lane,height),p4=toLane(x+w,y+h,lane,height);
    const min=Math.min(p1.y,p2.y,p3.y,p4.y),max=Math.max(p1.y,p2.y,p3.y,p4.y);
    const stride=rowHeight*4;
    return {first:Math.max(0,Math.floor((min-firstRow)/stride-1)*4),
      last:Math.max(0,Math.ceil((max-firstRow)/stride+1)*4)};
  },(next,prev)=>{
    if(!prev||next.first!==prev.first||next.last!==prev.last)scheduleOnRN(setRange,next);
  });

  const items=cards[status],completed=status==='done';
  return <GestureDetector gesture={Gesture.Simultaneous(move,rotation)}>
    <Animated.View collapsable={false} style={[styles.lane,{
      left:unit(worldInset),top:unit(worldInset),width:unit(laneWidth),height:unit(height),
    },transform]}>
      <Box x={0} y={0} w={laneWidth} h={height} r={11} fill={completed?'#121915':'#141414'}
        stroke={editing?C.sky:completed?'#293B32':C.line}/>
      <View pointerEvents={editing?'none':'auto'} style={StyleSheet.absoluteFill}>
        <StateMark x={19} y={25} size={15} state={status}/>
        <T x={33} y={31} w={laneWidth-78} size={15} weight="semi" col={completed?C.green:C.white}>{label}</T>
        <T x={laneWidth-53} y={30} w={39} align="right" size={11} weight="mono" col={completed?C.green:C.dim}>{items.length}</T>
        <Line x={9} end={laneWidth-9} y={46}/>
        {!items.length&&<T x={12} y={80} w={laneWidth-24} size={12} col={C.dim}>Henüz görev yok.</T>}
        {items.slice(range.first,range.last).map((task,index)=><BoardCard key={task.id} task={task} index={index+range.first}
          scene={scene} laneIds={laneIds} open={open} drop={drop} editing={editing}/>)}
        {!completed&&<Action x={8} y={height-52} w={cardWidth} h={44} title="Görev ekle" icon="plus"
          style="secondary" onPress={()=>add(status)}/>}
      </View>
    </Animated.View>
  </GestureDetector>;
}

const BoardCard=memo(function BoardCard({task,index,scene,laneIds,open,drop,editing}:{
  task:Task;index:number;scene:Scene;laneIds:LaneIds;open:(id:string)=>void;drop:Drop;editing:boolean;
}){
  const {unit,scale}=useDesign();
  const {camera,layout,heights,draggingLane,pan}=scene;
  const x=useSharedValue(0),y=useSharedValue(0),dragging=useSharedValue(false);
  const start=useSharedValue({x:0,y:0});
  const pinched=useSharedValue(false);
  const cardTop=firstRow+index*rowHeight;
  const cardMid=cardTop+cardHeight/2;
  const status=task.status,taskId=task.id;
  const gesture=Gesture.Pan().enabled(!editing).maxPointers(1).activateAfterLongPress(230).blocksExternalGesture(pan)
    .onBegin(event=>{
      pinched.value=false;
      start.value={x:event.absoluteX,y:event.absoluteY};
    })
    .onTouchesDown((event,manager)=>{
      if(event.numberOfTouches>1){pinched.value=true;manager.fail();}
    })
    .onStart(()=>{
      dragging.value=true;
      draggingLane.value=status;
      cancelAnimation(camera.x);
      cancelAnimation(camera.y);
      cancelAnimation(camera.zoom);
      cancelAnimation(x);
      cancelAnimation(y);
    })
    .onUpdate(event=>{
      if(event.numberOfPointers!==1)return;
      const unitScale=scale*camera.zoom.value;
      const delta=rotate((event.absoluteX-start.value.x)/unitScale,(event.absoluteY-start.value.y)/unitScale,
        -layout.value[status].rotation);
      x.value=delta.x;
      y.value=delta.y;
    })
    .onEnd(event=>{
      if(pinched.value||event.numberOfPointers>1)return;
      const unitScale=scale*camera.zoom.value;
      const dx=(event.absoluteX-start.value.x)/unitScale,dy=(event.absoluteY-start.value.y)/unitScale;
      if(Math.hypot(dx,dy)<10)return;
      const current=layout.value,shape=heights.value;
      const center=fromLane(laneWidth/2,cardMid,current[status],shape[status]);
      for(const target of [status,...laneOrder.filter(lane=>lane!==status)]){
        const p=toLane(center.x+dx,center.y+dy,current[target],shape[target]);
        if(p.x<0||p.x>laneWidth||p.y<0||p.y>shape[target])continue;
        const original=laneIds[target],ids=original.filter(id=>id!==taskId);
        const row=clamp(Math.round((p.y-firstRow-cardHeight/2)/rowHeight),0,ids.length);
        if(target===status&&(target==='done'||row===index))return;
        scheduleOnRN(drop,taskId,target,ids[row]);
        return;
      }
    })
    .onFinalize(()=>{
      x.value=withSpring(0,{damping:25,stiffness:350});
      y.value=withSpring(0,{damping:25,stiffness:350});
      if(dragging.value&&draggingLane.value===status)draggingLane.value=null;
      dragging.value=false;
    });
  const transform=useAnimatedStyle(()=>({
    zIndex:dragging.value?8:0,
    transform:[{translateX:x.value},{translateY:y.value},{scale:dragging.value?1.035:1}],
    opacity:dragging.value?.92:1,
  }));
  const blocker=status==='done'?'':task.blocker;
  const needsPush=status==='done'&&task.githubAt===null;
  return <GestureDetector gesture={gesture}>
    <Animated.View collapsable={false} entering={FadeIn.duration(145)} layout={LinearTransition.duration(170)}
      style={[styles.lane,{left:unit(8),top:unit(cardTop),width:unit(cardWidth),height:unit(cardHeight)},transform]}>
      <Hit x={0} y={0} w={cardWidth} h={cardHeight} label={[task.title,blocker?'Engel: '+blocker:'',needsPush?'GitHub’a gönderilmedi':''].filter(Boolean).join(', ')} action={()=>open(task.id)}>
        <Box x={0} y={0} w={cardWidth} h={cardHeight} r={8} fill={C.surface} stroke={C.line}/>
        <T x={10} y={21} w={cardWidth-(needsPush?40:20)} size={13} weight="medium" strike={status==='done'} col={status==='done'?C.soft:C.white}>{task.title}</T>
        {needsPush&&<PushWarning x={cardWidth-25} y={6} tilt/>}
        <TagRow x={10} y={29} labels={task.labels.slice(0,1)}/>
        {task.dueOn&&<T x={cardWidth-76} y={43} w={66} size={10.5} align="right" weight="mono" col={C.dim}>
          {shortDate(fromDay(task.dueOn))}
        </T>}
        {blocker?<><Box x={8} y={51} w={cardWidth-16} h={15} r={4} fill={C.dangerBg}/>
          <I x={17} y={59} name="flag" size={10} col={C.danger}/>
          <T x={25} y={62} w={cardWidth-38} size={10} col={C.danger}>{blocker}</T>
        </>:status==='done'&&task.completedAt!==null&&<I x={cardWidth-16} y={59} name="check" size={14} col={C.green}/>}
      </Hit>
    </Animated.View>
  </GestureDetector>;
});

const styles=StyleSheet.create({
  viewport:{position:'absolute',left:0,right:0,overflow:'hidden'},
  grid:{backgroundColor:'#131313'},
  world:{position:'absolute',left:0,top:0,overflow:'visible',transformOrigin:'top left'},
  lane:{position:'absolute',overflow:'visible'},
  toolbar:{position:'absolute',left:0,right:0,bottom:0,backgroundColor:C.bg},
});
