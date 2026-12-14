import {X,Check,TriangleAlert} from 'lucide-react';
import type {Conference,Project,Clip} from './types';

export type Choice = {full:boolean;bundle:boolean;labels:boolean;intro?:boolean};
type Props={
  project:Project; choice:Choice; change:(s:Choice|null)=>void;
  update:(p:Partial<Project>)=>void; clips:Clip[]; duration:string; valid:boolean;
  rates:number[]; setRate:(n:number)=>void; currentTime:number; total:number;
  mode:'precise'|'quick'; setMode:(mode:'precise'|'quick')=>void; generate:(effectiveMode:'precise'|'quick')=>void;
};

export default function Share({project,choice,change,update,clips,duration,valid,rates,setRate,currentTime,total,mode,setMode,generate}:Props) {
  const conf=project.conference||{};
  const patch=(p:Partial<Conference>)=>update({conference:{...conf,...p}});
  const fields = [['surgeon','术者'],['hospital','医院'],['department','科室'],['meeting','会议名称']] as const;
  const included=(time:number)=>choice.full?time>=0&&time<total:clips.some(c=>time>=c.start&&time<c.end);
  const chosen=conf.cover!=null && included(conf.cover);
  const rate=project.exportSpeed??1;
  const custom=!choice.full && clips.some(c=>c.speed!=null);
  const labels=project.annotations.length && !project.renderedAnnotations;
  const credits=choice.intro||choice.bundle;
  const quick=!choice.bundle && !choice.intro && rate===1 && !custom && !(choice.labels && labels);
  return <div className="about-backdrop">
    <div className={'share-sheet'+(credits?'':' compact-share')} role="dialog" aria-modal="true" aria-label="导出与分享">
      <button className="about-close" aria-label="关闭导出" onClick={()=>change(null)}><X size={18}/></button>
      <h2>导出与分享</h2>
      {choice.bundle && <p className="share-intro">网页可按步骤播放，PPT 可继续编辑。请将整个演示包带到会场。</p>}
      <div className="share-grid">
        <div>
          <label>导出范围<select aria-label="导出范围" autoFocus value={choice.full?'all':'kept'} onChange={e=>change({...choice,full:e.target.value==='all'})}>
            <option value="kept" disabled={!clips.length}>仅保留的 {clips.length} 段</option><option value="all">完整视频</option>
          </select></label>
          <label>导出格式<select aria-label="导出格式" value={choice.bundle?'bundle':'mp4'} onChange={e=>change({...choice,bundle:e.target.value==='bundle'})}>
            <option value="mp4">MP4 视频</option><option value="bundle">演示包</option>
          </select></label>
          <label>导出倍速<select aria-label="导出倍速" value={rate} onChange={e=>setRate(Number(e.target.value))}>{rates.map(x=><option key={x} value={x}>{+x.toFixed(3)}×</option>)}</select></label>
          {custom && <p>单独设速的片段保持原设置。</p>}
          {(!!labels||project.renderedAnnotations) && <>
          <label>画面标注<input type="checkbox" disabled={!labels} checked={!!project.renderedAnnotations||!!labels&&choice.labels} onChange={e=>change({...choice,labels:e.target.checked})}/></label>
          <p>{project.renderedAnnotations?'原视频已含标注，无法移除。':choice.labels?'包含文字、引线、区域和定格讲解。':'此次导出将省略标注及定格。'}</p></>}
          {quick && <div className="mode-switch">
            <button className={mode==='precise'?'selected':''} onClick={()=>setMode('precise')}>精准</button>
            <button className={mode==='quick'?'selected':''} onClick={()=>setMode('quick')}>快速</button>
          </div>}
          <p>{!quick?'为保留画面效果和播放兼容性，将精准生成。':mode==='quick'?'受关键帧限制，可能多出或缺少边缘画面。':'逐段重新编码，适合教学展示。'}</p>
        </div>
        <div>
          {choice.bundle && <h3 className="share-fields-title">演示标题与署名</h3>}
          <label>视频标题<input value={project.title} maxLength={75} onChange={e=>update({title:e.target.value})}/></label>
          {credits && fields.map(([key,label])=><label key={key}>{label}<input maxLength={55} value={conf[key]||''} placeholder="选填" onChange={e=>patch({[key]:e.target.value})}/></label>)}
          <label>片头显示标题与署名 · 3 秒<input type="checkbox" checked={!!choice.intro} onChange={e=>change({...choice,intro:e.target.checked})}/></label>
          {choice.bundle && <button className="cover" disabled={!included(currentTime)} onClick={()=>patch({cover:chosen?undefined:currentTime})}>{chosen?'已选封面 · 恢复自动选择':included(currentTime)?'将暂停画面设为封面':'封面自动选自成片'}</button>}
          {credits && <p>{choice.bundle?'署名和会议信息将显示在网页与 PPT 中。':'署名将在片头显示 3 秒。'}</p>}
        </div>
      </div>
      <div className={'share-summary'+(choice.full&&clips.length?' all-footage':'')}>
        {choice.full&&clips.length?<TriangleAlert size={16}/>:<Check size={16}/>}
        {choice.full?(clips.length?'包含未保留的画面':'完整视频'):'按成片顺序导出 '+clips.length+' 段'}<strong>{valid?'预计 '+duration:'请先修正片段时间'}</strong></div>
      <footer><p>不导出私人备注。分享前请确认画面、声音和标题已脱敏。</p><button className="primary" onClick={()=>generate(quick?mode:'precise')} disabled={!valid||!project.title.trim()}>确认生成</button></footer>
    </div>
  </div>;
}
