import {useEffect, useRef, useState} from 'react';
import {ArrowRight, Check, Play, RotateCcw, Scissors, X} from 'lucide-react';
import sample from '../assets/practice.mp4';
import './guide.css';

const topics = [
  {name:'记位置', heading:'讲到哪一步，就跳到哪一步', steps:[
    ['标记画面','看到准备讲解的画面，点「记位置」或按 N。只记一个位置，不需要设结束时间。'],
    ['给这一步起名','在左栏填写名称，例如「重建与检查」。把鼠标移到步骤上，点铅笔也可以改名。'],
    ['开始讲解','点右上角「演示」，再点左侧的步骤名。暂停时跳转仍会停在该画面。按 Esc 返回。'],
  ]},
  {name:'做标注', heading:'把讲解放到画面上', steps:[
    ['停在关键画面','按空格暂停。左右方向键前后移动 5 秒，按住 Shift 可微调 1 秒。'],
    ['输入说明','按 T 输入文字，回车确认。拖动调整位置，双击改字。用 L 标引线、B 画边界、R 给区域着色。'],
    ['决定显示多久','在左栏选 3 秒、5 秒或 10 秒。按住 H 对照原画面。要让镜头额外停留几秒，可用「定格讲解」。'],
  ]},
  {name:'导出与分享', heading:'先看一遍，再交给同行', steps:[
    ['预览保留片段','每段按两次 K。点「成片」调整顺序和倍速，点右下角「预览」连播。两段以上可「检查衔接」。'],
    ['保存编辑进度','按 ⌘S 保存项目。留好原片和项目文件，之后可以继续修改。请勿分享含私人备注和路径的项目文件。'],
    ['确认交付范围','点「导出与分享」，确认范围。发给同行选 MP4，现场讲解可选演示包。完整视频会包含未保留的画面，交付前请检查脱敏。'],
  ]},
];
type Phase='ready'|'marking'|'kept'|'preview'|'done';
const clock=(n:number)=>'00:'+Math.floor(n).toString().padStart(2,'0')+'.'+Math.floor(n*10%10);

function Practice({onFinish,hasVideo}:{onFinish:()=>void;hasVideo:boolean}){
  const video=useRef<HTMLVideoElement>(null);
  const [phase,setPhase]=useState<Phase>('ready');
  const [at,setAt]=useState(4);
  const [start,setStart]=useState(4);
  const [end,setEnd]=useState(8);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState(false);
  const marking=phase==='marking';
  const playing=phase==='preview';
  const currentEnd=marking?at:end;
  function reset(){
    const v=video.current!;
    v.pause();v.currentTime=4;setAt(4);setPhase('ready');
  }
  function action(){
    const v=video.current;
    if(!v||!ready)return;
    if(phase==='ready'){
      setStart(v.currentTime);setPhase('marking');
      v.play().catch(()=>setError(true));
    }else if(marking){
      if(v.currentTime<start+.1)return;
      v.pause();setEnd(v.currentTime);setAt(v.currentTime);setPhase('kept');
    }else if(phase==='kept'||phase==='done'){
      v.pause();v.currentTime=start;setAt(start);setPhase('preview');
      v.play().catch(()=>setError(true));
    }
  }
  useEffect(()=>{
    const onKey=(event:KeyboardEvent)=>{
      if(event.key.toLowerCase()!=='k'||event.altKey||event.metaKey||event.ctrlKey||event.repeat)return;
      if(phase==='ready'||marking){event.preventDefault();action()}
    };
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  });
  useEffect(()=>{
    const v=video.current!;
    if(!marking&&!playing)return;
    const stop=playing?end:Math.min(start+4,12);
    let id:number;
    function tick(){
      if(v.currentTime>=stop||v.ended){
        v.pause();v.currentTime=stop;setAt(stop);
        if(playing)setPhase('done');
        return;
      }
      setAt(v.currentTime);
      id=requestAnimationFrame(tick);
    }
    id=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(id);
  },[phase,start,end]);
  const copy={
    ready:['从这里开始保留','已停在第 4 秒。点「开始保留」或按 K，样片就会播放。'],
    marking:['选好结尾，再按一次 K','可以随时点「结束保留」。样片会在 4 秒后自动暂停，等你确认。'],
    kept:['绿色这一段会进入成片','点「预览这 1 段」，看看刚才保留的内容。原视频始终不变。'],
    preview:['正在预览保留的片段','正式剪辑时，你可以重复按两次 K 保留更多片段，然后一次看完。'],
    done:['你已经剪好了第一段','换成自己的视频，按空格播放，在开头和结尾各按一次 K，再点「导出与分享」。'],
  }[phase];
  return <>
    <div className="lesson-copy" aria-live="polite"><h2>{copy[0]}</h2><p>{copy[1]}</p></div>
    <video src={sample} muted playsInline ref={video} onLoadedMetadata={e=>{e.currentTarget.currentTime=4;setReady(true)}} onError={()=>setError(true)}/>
    <div className="lesson-track">
      {phase!=='ready'&&<i style={{left:start/12*100+'%',width:Math.max(0,currentEnd-start)/12*100+'%'}}/>}
      <b style={{left:at/12*100+'%'}}/>
    </div>
    <div className="lesson-clock"><span>{clock(at)}　/　00:12.0</span>
      <span>{phase==='ready'?'内置样片，练习不会保存':'已选 '+(currentEnd-start).toFixed(1)+' 秒'}</span></div>
    <footer>
      <button onClick={reset}><RotateCcw size={15}/>重新练习</button>
      {error?<p role="alert">样片播放失败，请关闭后重试。</p>:phase==='done'?
        <button className="primary" onClick={onFinish}>{hasVideo?'回到我的视频':'选择我的视频'}<ArrowRight size={16}/></button>:
        <button className="primary" disabled={playing||!ready||(marking&&at<start+.1)} onClick={action}>
          {playing||phase==='kept'?<><Play size={16}/>{playing?'正在预览':'预览这 1 段'}</>:<><Scissors size={16}/>{marking?'结束保留':'开始保留'}<kbd>K</kbd></>}
        </button>}
    </footer>
  </>;
}

export default function Guide({close,begin,hasVideo}:{close:()=>void;begin:()=>void;hasVideo:boolean}){
  const [page,setPage]=useState(0);
  const modal=useRef<HTMLDialogElement>(null);
  const topic=topics[page-1];
  useEffect(()=>{
    const dialog=modal.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog ref={modal} aria-label="新手指南" className="guide" onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <section>
      <header><strong>新手指南</strong><button aria-label="关闭指南" onClick={close}><X size={17}/></button></header>
      <nav aria-label="学习内容">{['剪一段',...topics.map(t=>t.name)].map((label,i)=>
        <button key={label} aria-pressed={page===i} onClick={()=>setPage(i)}>{label}</button>)}</nav>
      {!topic?<Practice onFinish={begin} hasVideo={hasVideo}/>:<>
        <h2>{topic.heading}</h2>
        <ol>{topic.steps.map(([heading,copy])=><li key={heading}><strong>{heading}</strong><p>{copy}</p></li>)}</ol>
        <footer><button className="primary" onClick={begin}><Check size={16}/>{hasVideo?'回到我的视频':'选择我的视频'}</button></footer>
      </>}
    </section>
  </dialog>;
}
