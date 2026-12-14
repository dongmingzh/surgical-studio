import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import {
  ArrowRight, Play, Pause, BookOpen, RotateCw, VolumeX, Baseline, Spline, Blend, MousePointer2, ChevronDown, PanelLeft, Share as ShareIcon, Plus, FolderOpen, Save, Presentation,
  Scissors, Captions, Download, Maximize2, Repeat2, Volume2, FileVideo,
  Trash2, FolderInput, X, Check, AlertCircle, RotateCcw,
  ArrowUp, ArrowDown, Eye, MapPin, ExternalLink, Keyboard, MoreHorizontal, Pencil, Info,
} from 'lucide-react';
import type { Annotation, AnnotationPoint, Chapter, Clip, Metadata, OpenResult, Progress, Project, VideoResult } from './types';
import { lengthOf, rateOf, runtime, transitions, rateForTarget, viewport } from './timeline.mts';
import {splitHolds} from '../electron/holds.mjs';
import Share, {type Choice} from './Share';
import {captionLayout,ribbon} from '../electron/caption.mjs';
import Guide from './Guide';
import studioLogo from '../assets/icon.svg';

const fresh = (): Project => ({
  version: 1, title: '未命名手术视频', videoPath: '', chapters: [], clips: [],
  annotations: [], selectedChapters: [], clipOrder: [],
});
function normalizeProject(input: Project): Project {
  const chapters = [...(input.chapters || [])];
  const known = new Set(chapters.map(chapter => chapter.id));
  for (const clip of input.clips || []) {
    if (!known.has(clip.id)) chapters.push({ ...clip, note: '' });
    known.add(clip.id);
  }
  const selectedChapters = [...new Set([...(input.selectedChapters || []), ...(input.clips || []).map(clip => clip.id)])]
    .filter(id => known.has(id));
  return { ...input, chapters, clips: [], selectedChapters,
    clipOrder: [...new Set([...(input.clipOrder || []), ...selectedChapters])].filter(id => selectedChapters.includes(id)) };
}
const uid = () => crypto.randomUUID();
const fmt = (value: number) => {
  const n = Math.max(0, Math.floor(Number(value) || 0));
  return [Math.floor(n / 3600), Math.floor(n % 3600 / 60), n % 60]
    .map(x => String(x).padStart(2, '0')).join(':');
};
const brief = (s:number) => s < 1 ? Math.round(s*1000)+' 毫秒' : fmt(Math.round(s));
const fmtEdit = (value: number) => {
  const ms = Math.max(0,Math.round((Number(value)||0)*1000));
  const tail = String(ms%1000).padStart(3,'0').replace(/0+$/,'');
  return fmt(ms/1000) + (tail ? '.'+tail : '');
};
const parse = (value: string) => {
  if (!/^\d+(?::\d{1,2}){0,2}(?:\.\d+)?$/.test(value.trim())) return NaN;
  const parts = value.trim().split(':').map(Number);
  if (parts.slice(1).some(n=>n>=60)) return NaN;
  return !parts.length || parts.length > 3 || parts.some(n => !Number.isFinite(n) || n < 0)
    ? NaN : parts.reduce((sum, n) => sum * 60 + n, 0);
};
const sizeLabel = (bytes: number) => bytes >= 1024 ** 3
  ? (bytes / 1024 ** 3).toFixed(2) + ' GB'
  : (bytes / 1024 ** 2).toFixed(1) + ' MB';
const errText = (e: unknown) => e instanceof Error
  ? e.message.replace(/^Error invoking remote method '[^']+': Error: /, '')
  : String(e);
const annotationPalette = { coral: '#E78979', teal: '#80C9C2', amber: '#E9CA80' };
const exportSpeeds = [0.5, 1, 1.25, 1.5, 2];
const defaultAnnotationText = (text: string) => ['输入画面说明', '点击此处输入文字'].includes(text);
function completed(p: Project, recording: string | null, drawing: string | null) {
  return { ...p, chapters: p.chapters.filter(c => c.id !== recording),
    annotations: p.annotations.filter(a => a.id !== drawing && (a.style === 'region' || a.style === 'outline' ? (a.points?.length || 0) >= 3 : a.text.trim())) };
}
function contourPath(points: AnnotationPoint[], close: boolean) {
  if (!points.length) return '';
  const scaled = points.map(p => ({ x: p.x * 100, y: p.y * 100 }));
  if (!close || scaled.length < 3) return scaled.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' ');
  return `M ${scaled[0].x} ${scaled[0].y} ` + scaled.map((p, i) => {
    const prev = scaled[(i - 1 + scaled.length) % scaled.length], next = scaled[(i + 1) % scaled.length], after = scaled[(i + 2) % scaled.length];
    return `C ${p.x + (next.x - prev.x) / 6} ${p.y + (next.y - prev.y) / 6} ${next.x - (after.x - p.x) / 6} ${next.y - (after.y - p.y) / 6} ${next.x} ${next.y}`;
  }).join(' ') + ' Z';
}

function TimeInput(props: { label: string; value: number | null | undefined; onChange: (value: number | null) => void; required?: boolean }) {
  const { label, value, onChange, required } = props;
  const [draft, setDraft] = useState(value == null ? '' : fmtEdit(value));
  useLayoutEffect(() => setDraft(value == null ? '' : fmtEdit(value)), [value]);
  const commit = () => {
    if (!draft.trim()) { if (required) setDraft(value == null ? '' : fmtEdit(value)); else onChange(null); return; }
    if (value!=null && draft === fmtEdit(value)) return;
    const n = parse(draft);
    if (Number.isFinite(n)) onChange(n);
    else setDraft(value == null ? '' : fmtEdit(value));
  };
  return <label className="field">
    <span>{label}</span>
    <input aria-label={label} value={draft} placeholder="00:00:00"
      onChange={e => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={e => { if (e.nativeEvent.isComposing) return; if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {e.stopPropagation();setDraft(value==null?'':fmtEdit(value));requestAnimationFrame(()=>{if(document.activeElement instanceof HTMLInputElement)document.activeElement.blur()})} }} />
  </label>;
}

type Preview = { clips: Clip[]; index: number; cuts:boolean };
type ExportResult = { output: string; projectFile: string; metadata: Metadata; fullVideo: boolean };

export default function App() {
  const [project, setProject] = useState<Project>(fresh);
  const [projectPath, setProjectPath] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<Metadata | null>(null);
  const [videoURL, setVideoURL] = useState<string | null>(null);
  const [playbackURL, setPlaybackURL] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [annotationId, setAnnotationId] = useState<string | null>(null);
  const [inlineEdit, setInlineEdit] = useState<{ id: string; field: 'text' | 'subtitle'; draft: string } | null>(null);
  const inlineEditCancelled = useRef(false);
  const redoDrawing=useRef<Annotation|null>(null);
  const [drawingId, setDrawingId] = useState<string | null>(null);
  const [placingTargetId, setPlacingTargetId] = useState<string | null>(null);
  const [tab, setTab] = useState<'chapters' | 'clips' | 'annotations'>('chapters');
  const [collapsed,setCollapsed]=useState(false);
  const lastVolume=useRef(1);
  const [quiet,setQuiet]=useState(false);
  const [presenting, setPresenting] = useState(false);
  const [hidden, setHidden]=useState(false);
  const [guides,setGuides]=useState({x:false,y:false});
  const [hold,setHold]=useState<{elapsed:number;paused:boolean;seek?:number}|null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [volume, setVolume] = useState(1);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const [loopStepId, setLoopStepId] = useState<string | null>(null);
  const [mode, setMode] = useState<'quick' | 'precise'>('precise');
  const exportSpeed = project.exportSpeed ?? 1;
  const setExportSpeed = (exportSpeed:number) => setProject(old=>({...old,exportSpeed}));
  const [goal,setGoal] = useState('');
  const [zoom,setZoom]=useState<{from:number;to:number}|null>(null);
  const [share, setShare] = useState<Choice|null>(null);
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<Progress | null>(null);
  const [loadingVideo, setLoadingVideo] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [dragging, setDragging] = useState(false);
  const [guide,setGuide]=useState(false);
  const showGuide=()=>{
    videoRef.current?.pause();
    setGuide(true);
  };
  const [help, setHelp] = useState(false);
  const [bundleDir,setBundleDir]=useState('');
  const [showAbout, setShowAbout] = useState(false);
  const [frameSize, setFrameSize] = useState({ width: 960, height: 540 });
  const videoRef = useRef<HTMLVideoElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const hoverClock = useRef<HTMLOutputElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const annotationPanel=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const panel=annotationPanel.current;
    if (!panel) return;
    panel.scrollTop=0;
    const item=panel.querySelector<HTMLElement>('.annotation-list .active');
    if(item) item.parentElement!.scrollTop=item.offsetTop;
  },[annotationId,tab]);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const recoveryStarted = useRef(false);
  const userOpened = useRef(false);
  const pendingSave=useRef(false);
  const savedSnapshot = useRef<string | null>(null);
  const previewTransition = useRef(false);
  const undoStack = useRef<Project[]>([]);
  const redoStack = useRef<Project[]>([]);
  const skipHistory = useRef(false);
  const historyPause = useRef(false);
  const lastClipChoice = useRef<number | null>(null);
  const complete = useMemo(() => {
    const original=redoDrawing.current;
    const source=original && original.id===drawingId ? {...project,annotations:project.annotations.map(a=>a.id===original.id?original:a)} : project;
    return completed(source,recordingId,source===project?drawingId:null);
  },[project,recordingId,drawingId]);
  const snapshot=useMemo(()=>JSON.stringify(complete),[complete]);
  useEffect(()=>{if(!drawingId)redoDrawing.current=null},[drawingId]);
  useEffect(() => {
    if (skipHistory.current) { skipHistory.current = false; return; }
    if (historyPause.current) return;
    const last = undoStack.current.at(-1);
    if (!last || JSON.stringify(last) !== snapshot) {
      undoStack.current.push(complete);
      if (undoStack.current.length > 100) undoStack.current.shift();
      redoStack.current = [];
    }
  }, [complete]);
  const undo = () => {
    if (undoStack.current.length < 2) return;
    redoStack.current.push(undoStack.current.pop()!);
    skipHistory.current = true; setProject(undoStack.current.at(-1)!); setNotice('已撤销上一步编辑。');
  };
  const redo = () => {
    const next = redoStack.current.pop(); if (!next) return;
    undoStack.current.push(next); skipHistory.current = true; setProject(next); setNotice('已恢复上一步编辑。');
  };
  const finishDragHistory = () => { setGuides({x:false,y:false}); historyPause.current = false; setProject(old => ({ ...old })); };

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new ResizeObserver(() => setFrameSize({ width: frame.clientWidth, height: frame.clientHeight }));
    observer.observe(frame);
    setFrameSize({ width: frame.clientWidth, height: frame.clientHeight });
    return () => observer.disconnect();
  }, []);

  const selected = project.chapters.find(c => c.id === selectedId) || null;
  const selectedAnnotation = project.annotations.find(a => a.id === annotationId) || null;
  const videoRatio = metadata?.width && metadata?.height ? metadata.width / metadata.height : 16 / 9;
  const contentWidth = Math.min(frameSize.width, frameSize.height * videoRatio);
  const contentHeight = contentWidth / videoRatio;
  const contentLeft = (frameSize.width - contentWidth) / 2;
  const contentTop = (frameSize.height - contentHeight) / 2;
  const annotationBounds = { left: contentLeft, top: contentTop, width: contentWidth, height: contentHeight };
  const chron = useMemo(() => [...project.chapters].sort((a, b) => a.start - b.start), [project.chapters]);
  const activeAtTime = chron.findLast(c => c.start <= currentTime + .001);
  const visibleAnnotations = hidden || project.renderedAnnotations ? [] :
    project.annotations.filter(a => currentTime >= a.start && currentTime < a.end && (!(presenting || preview) || a.text.trim() || a.style === 'outline' || a.style === 'region'));
  useEffect(() => {
    if (tab !== 'annotations' || presenting || preview) {
      setDrawingId(null); setPlacingTargetId(null); setInlineEdit(null);
      if (drawingId || placingTargetId || project.annotations.length!==complete.annotations.length) setProject(p=>({...p,annotations:complete.annotations}));
    }
  }, [tab, presenting, !!preview]);
  const queue = useMemo(() => {
    const items = project.chapters.filter(c => project.selectedChapters.includes(c.id)).map(c => ({
      id: c.id, name: c.name, start: c.start, end: c.end ?? NaN, speed:c.speed,
    }));
    const order = project.clipOrder || [];
    return items.sort((a, b) => {
      const ai = order.indexOf(a.id), bi = order.indexOf(b.id);
      if (ai < 0 && bi < 0) return 0;
      if (ai < 0) return 1;
      if (bi < 0) return -1;
      return ai - bi;
    });
  }, [project.chapters, project.selectedChapters, project.clipOrder]);
  const videoReady = !!metadata?.duration;
  const recordingChapter = project.chapters.find(c => c.id === recordingId) || null;
  const keptHere = queue.some(c => Number.isFinite(c.end) && currentTime >= c.start && currentTime < c.end);
  const queueDuration = queue.reduce((n, c) => n + (Number.isFinite(c.end) ? c.end - c.start : 0), 0);
  const missingEnds = queue.some(c => !Number.isFinite(c.end));
  const invalidQueue = !videoReady || queue.some(c => !Number.isFinite(c.start) || !Number.isFinite(c.end) ||
    c.start < 0 || c.end <= c.start || c.end > (metadata?.duration || 0) + .25);
  const previewTotal = preview ? runtime(preview.clips,exportSpeed) : 0;
  const previewOffset = preview ? runtime(preview.clips.slice(0,preview.index),exportSpeed) : 0;
  const previewClip = preview?.clips[preview.index];
  const playRate = previewClip ? rateOf(previewClip,exportSpeed) : speed;
  const displayTime = previewClip ? previewOffset + (hold?.elapsed ?? previewClip.hold ?? 0) + Math.max(0, Math.min(previewClip.end - previewClip.start, currentTime - previewClip.start))/playRate : currentTime;
  const maxTime = preview ? previewTotal : metadata?.duration || 1;
  const view = zoom && !preview && !presenting ? zoom : {from:0,to:maxTime};
  const span = view.to-view.from;
  const percent = (at:number)=>100*(at-view.from)/span;
  const frame = 1/(metadata?.fps || 30);
  const labels = project.renderedAnnotations ? [] : complete.annotations;
  const parts:Clip[] = useMemo(()=>splitHolds(queue,labels),[queue,complete]);
  const durationOut = runtime(parts,exportSpeed);
  const customRate = rateForTarget(parts,parse(goal));
  const fullClip = [{id:'full-video',name:project.title,start:0,end:metadata?.duration??0}];
  const shareTime = runtime(splitHolds(share?.full?fullClip:queue,share?.labels?labels:[]),exportSpeed);
  const rates = [...new Set([...exportSpeeds,exportSpeed])].sort((a,b)=>a-b);
  const focusClip = (c:Chapter) => {
    const end = c.end ?? c.start;
    setZoom(viewport(maxTime,(end+c.start)/2,end-c.start+30));
  };
  useEffect(()=>{
    if (zoom && !preview && !presenting && (currentTime<zoom.from-.002 || currentTime>zoom.to+.002))
      setZoom(viewport(maxTime,currentTime,span));
  },[currentTime,preview,presenting,maxTime]);
  const availableLoopStep = activeAtTime?.end != null && currentTime <= activeAtTime.end ? activeAtTime : null;
  const loopChapter = project.chapters.find(c => c.id === loopStepId) || null;

  const update = (patch: Partial<Project>) => setProject(old => ({ ...old, ...patch }));
  const showError = (e: unknown) => { setFailure(errText(e)); setBusy(null); };
  const seek = (time: number) => {
    if (!videoRef.current || !Number.isFinite(time)) return;
    const clamped = Math.max(0, Math.min(metadata?.duration || time, time));
    videoRef.current.currentTime = clamped;
    setCurrentTime(clamped);
  };
  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (hold) { setHold({...hold,paused:!hold.paused});return; }
    if (video.paused) video.play().catch(showError);
    else video.pause();
  };
  const loadVideo = (r: VideoResult) => {
    const next = { ...fresh(), title: r.metadata.name.replace(/\.[^.]+$/, ''), videoPath: r.path, videoMetadata: r.metadata };
    undoStack.current = [next]; redoStack.current = []; skipHistory.current = true;
    setProject(next); savedSnapshot.current = null; setProjectPath(null);
    setMetadata(r.metadata); setVideoURL(r.url); setPlaybackURL(r.url);
    setTab('chapters'); setAnnotationId(null); setPlaying(false); setLoop(false); setLoopStepId(null); lastClipChoice.current = null;
    setSelectedId(null); setRenamingId(null); setRecordingId(null); setDrawingId(null); setPlacingTargetId(null); setInlineEdit(null); setZoom(null); setHold(null); setGoal(''); setPreview(null); setBundleDir(''); setExportResult(null); setCurrentTime(0);
    setNotice(null); setFailure(null);
  };
  const loadProject = (r: OpenResult) => {
    const next = normalizeProject({ ...fresh(), ...r.project, videoMetadata: r.metadata || r.project.videoMetadata,
      clips: r.project.clips || [], annotations: r.project.annotations || [],
      selectedChapters: r.project.selectedChapters || [], clipOrder: r.project.clipOrder || [],
    });
    undoStack.current = [next]; redoStack.current = []; skipHistory.current = true;
    setProject(next); savedSnapshot.current = r.path ? JSON.stringify(next) : null;
    setProjectPath(r.path || null); setMetadata(r.metadata); setVideoURL(r.url); setPlaybackURL(r.url);
    setTab('chapters'); setAnnotationId(null); setPlaying(false); setLoop(false); setLoopStepId(null); lastClipChoice.current = null;
    setSelectedId(null); setRenamingId(null); setRecordingId(null); setDrawingId(null); setPlacingTargetId(null); setInlineEdit(null); setZoom(null); setHold(null); setGoal(''); setPreview(null); setBundleDir(''); setExportResult(null); setCurrentTime(0);
    if (!r.url) setFailure('找不到原始视频。请点击“重新定位视频”。');
    else { setNotice(r.project.clips?.length ? '项目已打开。旧片段已整理为关键步骤，原始时间保留。' : null); setFailure(null); }
  };
  const beforeSwitch = async () => {
    userOpened.current = true;
    if (busy || loadingVideo) return false;
    if (!project.videoPath || snapshot === savedSnapshot.current) return true;
    const answer = await window.studio.confirmSwitch();
    if (answer === 'cancel') return false;
    if (answer === 'discard') return true;
    const path = await window.studio.saveProject(complete, projectPath);
    if (!path) return false;
    setProjectPath(path); savedSnapshot.current = snapshot;
    return true;
  };
  const importVideo = async () => {
    try { if (!(await beforeSwitch())) return; setLoadingVideo('正在读取视频信息，大文件可能需要一些时间…'); const r = await window.studio.openVideo(); if (r) loadVideo(r); }
    catch (e) { showError(e); }
    finally { setLoadingVideo(null); }
  };
  const openProject = async () => {
    try { if (!(await beforeSwitch())) return; setLoadingVideo('正在打开项目并读取视频信息…'); const r = await window.studio.openProject(); if (r) loadProject(r); }
    catch (e) { showError(e); }
    finally { setLoadingVideo(null); }
  };
  const saveProject = async () => {
    if (recordingId || drawingId || placingTargetId) {setFailure('请完成本次保留或标注，再保存项目。');return}
    try {
      const path = await window.studio.saveProject(complete, projectPath);
      if (path) { savedSnapshot.current = snapshot; setProjectPath(path); setNotice('项目已保存。'); setFailure(null); }
    } catch (e) { showError(e); }
  };
  const relink = async () => {
    try {
      setLoadingVideo('正在读取重新定位的视频…');
      const r = await window.studio.relinkVideo();
      if (r) { update({ videoPath: r.path, videoMetadata: r.metadata }); setMetadata(r.metadata); setVideoURL(r.url); setPlaybackURL(r.url); setFailure(null); setNotice('视频已重新定位。'); }
    } catch (e) { showError(e); }
    finally { setLoadingVideo(null); }
  };
  const jump = (chapter: Chapter) => {
    setHold(null); setPreview(null); setLoop(false); setLoopStepId(null); if(!presenting)setTab('chapters'); setSelectedId(chapter.id); seek(chapter.start);
  };
  const addChapter = () => {
    if (!videoReady || recordingId || presenting) return;
    setPreview(null);
    const c: Chapter = { id: uid(), name: '关键步骤 ' + (project.chapters.length + 1), start: videoRef.current?.currentTime ?? currentTime, note: '' };
    update({ chapters: [...project.chapters, c] }); setSelectedId(c.id); setTab('chapters');
    setNotice(null);
  };
  const markKeep = (finishAt?: number) => {
    if (!videoReady || preview || presenting || busy) return;
    const time = finishAt ?? videoRef.current?.currentTime ?? currentTime;
    if (recordingChapter) {
      if (time <= recordingChapter.start) {
        setFailure('结束画面要晚于开始画面。请继续播放，再按 K。'); return;
      }
      if (time > (metadata?.duration || 0) + .05) {
        setFailure('结束时间不能超出视频总时长。'); return;
      }
      if (queue.some(c => Number.isFinite(c.end) && c.start < time && c.end > recordingChapter.start)) {
        setFailure('这段与已有保留片段重叠。请将结束画面设在已有片段之前，或删除重复片段。'); return;
      }
      setProject(old => ({ ...old,
        chapters: old.chapters.map(c => c.id === recordingChapter.id ? { ...c, end: time } : c),
        selectedChapters: [...new Set([...old.selectedChapters, recordingChapter.id])],
        clipOrder: [...new Set([...(old.clipOrder || []), recordingChapter.id])],
      }));
      setRecordingId(null); setSelectedId(recordingChapter.id);
      setNotice(`已保留 ${fmtEdit(recordingChapter.start)}—${fmtEdit(time)}，已加入成片。`);
      setFailure(null);
      return;
    }
    if (time >= (metadata?.duration || 0) - .1) { setFailure('已到视频结尾，请向前拨动后再开始保留。'); return; }
    if (queue.some(c => Number.isFinite(c.end) && time >= c.start && time < c.end)) {
      setFailure('当前位置已在保留片段中。请移动到未保留的画面再按 K。'); return;
    }
    const c: Chapter = { id: uid(), name: `保留片段 ${project.selectedChapters.length + 1}`, start: time, note: '' };
    setProject(old => ({ ...old, chapters: [...old.chapters, c] }));
    setRecordingId(c.id); setSelectedId(c.id); setTab('chapters');
    setNotice(null); setFailure(null);
  };
  const patchChapter = (patch: Partial<Chapter>) => {
    if (!selected) return;
    update({ chapters: project.chapters.map(c => c.id === selected.id ? { ...c, ...patch } : c) });
  };
  const finishRename = (chapterId: string, draft: string) => {
    const name = draft.trim();
    if (name) setProject(old => ({ ...old, chapters: old.chapters.map(c => c.id === chapterId ? { ...c, name } : c) }));
    else setFailure('步骤名称不能为空，已保留原名称。');
    setRenamingId(null);
  };
  const setBoundary = (which: 'start' | 'end') => {
    if (!selected) return;
    const time = videoRef.current?.currentTime ?? currentTime;
    if (which === 'end' && time <= selected.start) {
      setFailure('结束位置要晚于开始位置。请继续播放或按 → 向前拨动。'); return;
    }
    if (which === 'end' && selected.id === recordingId) { markKeep(time); return; }
    patchChapter(which === 'start' ? { start: time, end: selected.end != null && selected.end <= time ? null : selected.end } : { end: time });
    setFailure(null);
    setNotice(which === 'start' ? '开始位置已更新。' : '结束位置已记录。蓝色范围就是这一步的片段。');
  };
  const nudgeBoundary = (which: 'start' | 'end', delta: number) => {
    if (!selected) return;
    const current = which === 'start' ? selected.start : selected.end;
    if (current == null) return;
    const next = Math.round((current+delta)*1000)/1000;
    if (next < 0 || (metadata?.duration && next > metadata.duration) ||
      (which === 'start' && selected.end != null && next >= selected.end) ||
      (which === 'end' && next <= selected.start)) return;
    patchChapter({ [which]: next });
    seek(next);
  };
  const removeChapter = (chapterId: string) => {
    update({ chapters: project.chapters.filter(c => c.id !== chapterId),
      selectedChapters: project.selectedChapters.filter(x => x !== chapterId),
      clipOrder: (project.clipOrder || []).filter(x => x !== chapterId) });
    if (selectedId === chapterId) setSelectedId(null);
    if (renamingId === chapterId) setRenamingId(null);
    if (loopStepId === chapterId) { setLoop(false); setLoopStepId(null); }
    if (recordingId === chapterId) setRecordingId(null);
  };
  const toggleChapterClip = (chapterId: string, checked: boolean) => {
    const chapter = project.chapters.find(c => c.id === chapterId);
    if (checked && chapter?.end == null) {
      setSelectedId(chapterId); setTab('chapters');
      setFailure('先给这个步骤设置结束画面，才能加入成片。');
      return;
    }
    update({
      selectedChapters: checked ? [...project.selectedChapters, chapterId] : project.selectedChapters.filter(x => x !== chapterId),
      clipOrder: checked ? [...(project.clipOrder || []), chapterId] : (project.clipOrder || []).filter(x => x !== chapterId),
    });
  };
  const toggleChapterClipRange = (index: number, checked: boolean) => {
    const first = lastClipChoice.current;
    lastClipChoice.current = index;
    if (first == null) { toggleChapterClip(chron[index].id, checked); return; }
    const ids = chron.slice(Math.min(first, index), Math.max(first, index) + 1)
      .filter(c => !checked || c.end != null).map(c => c.id);
    const selectedChapters = checked
      ? [...new Set([...project.selectedChapters, ...ids])]
      : project.selectedChapters.filter(id => !ids.includes(id));
    update({ selectedChapters, clipOrder: checked
      ? [...new Set([...(project.clipOrder || []), ...ids])]
      : (project.clipOrder || []).filter(id => !ids.includes(id)) });
  };
  const addClip = () => {
    addChapter();
    setNotice('输入开始和结束时间，再勾选保留。');
  };
  const moveClip = (clipId: string, offset: number) => {
    const ids = queue.map(c => c.id), from = ids.indexOf(clipId), to = from + offset;
    if (from < 0 || to < 0 || to >= ids.length) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]); update({ clipOrder: ids });
  };
  const addAnnotation = (style: Annotation['style'] = 'lowerThird', source?:Chapter, template?:Annotation) => {
    if (!videoReady || project.renderedAnnotations || busy || presenting || preview) return;
    setHold(null); setPreview(null); setLoop(false); setLoopStepId(null);
    videoRef.current?.pause();
    const at = Math.max(0, Math.min(source?.start ?? videoRef.current?.currentTime ?? currentTime, (metadata?.duration || Infinity) - .1));
    seek(at);
    const vector = style === 'outline' || style === 'region';
    const a: Annotation = { id: uid(), text: source?.name || '', start: at,
      end: Math.min(metadata?.duration || at + 5, source?.end ?? Infinity, at + (source?3:5)), x: style === 'title' ? .32 : .5, y: style === 'title' ? .81 : style==='lowerThird' ? .865 : .84,
      size: style === 'title' ? 36 : 28, font: 'modern', style, points: vector ? [] : undefined, color: style === 'region' ? 'teal' : 'coral', opacity: .16 };
    if (template) Object.assign(a,{x:template.x,y:template.y,size:template.size,font:template.font,color:template.color,opacity:template.opacity});
    update({ annotations: [...complete.annotations, a] }); setAnnotationId(a.id); setTab('annotations');
    setDrawingId(vector ? a.id : null);
    setPlacingTargetId(style === 'anatomy' ? a.id : null);
    inlineEditCancelled.current = false;
    setInlineEdit(source || vector || style === 'anatomy' ? null : { id: a.id, field: 'text', draft: '' });
    setNotice(null);
  };
  const patchAnnotation = (patch: Partial<Annotation>) => {
    if (!selectedAnnotation) return;
    update({ annotations: project.annotations.map(a => a.id === selectedAnnotation.id ? { ...a, ...patch } : a) });
  };
  const deleteAnnotation = (id: string) => {
    update({ annotations: project.annotations.filter(a => a.id !== id) });
    if (annotationId === id) setAnnotationId(null);
    if (drawingId === id) setDrawingId(null);
    if (inlineEdit?.id === id) setInlineEdit(null);
    if (placingTargetId === id) setPlacingTargetId(null);
  };
  const startInlineEdit = (a: Annotation, field: 'text' | 'subtitle') => {
    if (presenting || preview || project.renderedAnnotations) return;
    videoRef.current?.pause(); setTab('annotations'); setAnnotationId(a.id);
    inlineEditCancelled.current = false;
    setInlineEdit({ id: a.id, field, draft: field === 'text' ? (defaultAnnotationText(a.text) ? '' : a.text) : a.subtitle || '' });
  };
  const finishInlineEdit = () => {
    if (!inlineEdit) return;
    if (inlineEditCancelled.current && !project.annotations.find(a => a.id === inlineEdit.id)?.text) deleteAnnotation(inlineEdit.id);
    else if (!inlineEditCancelled.current) {
      update({ annotations: project.annotations.map(a => a.id === inlineEdit.id ? { ...a, [inlineEdit.field]: inlineEdit.draft.trim() } : a) });
    }
    inlineEditCancelled.current = false; setInlineEdit(null);
  };
  const setAnnotationStart = (time: number) => {
    if (!selectedAnnotation || !metadata?.duration) return;
    if (time < 0 || time >= metadata.duration) { setFailure('出现时间必须在视频时长范围内。'); return; }
    const start = Math.max(0, Math.min(metadata.duration - .1, time));
    const duration = Math.max(.1, selectedAnnotation.end - selectedAnnotation.start);
    patchAnnotation({ start, end: Math.min(metadata.duration, start + duration) });
    seek(start); setFailure(null);
  };
  const setAnnotationEnd = (time: number) => {
    if (!selectedAnnotation || !metadata?.duration) return;
    if (time <= selectedAnnotation.start) { setFailure('消失时间要晚于出现时间。请先播放到后面的画面。'); return; }
    if (time > metadata.duration + .05) { setFailure('消失时间不能晚于视频结尾。'); return; }
    patchAnnotation({ end: Math.min(metadata.duration, time) }); setFailure(null);
  };
  const setAnnotationDuration = (seconds: number) => {
    if (!selectedAnnotation || !metadata?.duration) return;
    patchAnnotation({ end: Math.min(metadata.duration, selectedAnnotation.start + seconds) }); setFailure(null);
  };
  const trackPointer=(event:ReactPointerEvent,move:(ev:PointerEvent)=>void)=>{
    const el=event.target as Element;
    el.setPointerCapture(event.pointerId);
    const handle=(ev:PointerEvent)=>{if (ev.pointerId===event.pointerId && ev.buttons===1) move(ev)};
    const stop=()=>{window.removeEventListener('pointermove',handle);window.removeEventListener('pointerup',stop);window.removeEventListener('blur',stop);el.removeEventListener('lostpointercapture',stop);finishDragHistory()};
    el.addEventListener('lostpointercapture',stop);
    window.addEventListener('pointermove',handle);window.addEventListener('pointerup',stop);window.addEventListener('blur',stop);
  };
  const beginDragAnnotation = (e: ReactPointerEvent, a: Annotation) => {
    if (!frameRef.current || presenting || preview) return;
    historyPause.current = true;
    e.preventDefault(); setAnnotationId(a.id);
    const box = e.currentTarget.getBoundingClientRect();
    const dx=e.clientX,dy=e.clientY;
    const origin=a.style==='lowerThird'||a.style==='title'?captionLayout(a,videoRatio):a;
    const snap=(v:number,pad:number)=>{
      const edge=Math.min(.5,pad+.035);
      if (Math.abs(v-.5)<.012) return .5;
      return Math.max(edge,Math.min(1-edge,v));
    };
    const move = (ev: PointerEvent) => {
      const x=snap(origin.x+(ev.clientX-dx)/contentWidth,box.width/(2*contentWidth));
      const y=snap(origin.y+(ev.clientY-dy)/contentHeight,box.height/(2*contentHeight));
      setGuides({x:x===.5,y:y===.5});
      setProject(old => ({ ...old, annotations: old.annotations.map(item => item.id === a.id ? { ...item, x, y } : item) }));
    };
    trackPointer(e,move);
  };
  const beginDragTarget = (e: ReactPointerEvent, a: Annotation) => {
    if (!frameRef.current || presenting || preview) return;
    historyPause.current = true;
    e.preventDefault(); e.stopPropagation(); setAnnotationId(a.id);
    const rect = frameRef.current.getBoundingClientRect();
    const move = (ev: PointerEvent) => {
      const targetX = Math.max(.01, Math.min(.99, (ev.clientX - rect.left - contentLeft) / contentWidth));
      const targetY = Math.max(.01, Math.min(.99, (ev.clientY - rect.top - contentTop) / contentHeight));
      setProject(old => ({ ...old, annotations: old.annotations.map(item => item.id === a.id ? { ...item, targetX, targetY } : item) }));
    };
    trackPointer(e,move);
  };
  const pointFromPointer = (clientX: number, clientY: number): AnnotationPoint => {
    const rect = frameRef.current!.getBoundingClientRect();
    return { x: Math.max(.005, Math.min(.995, (clientX - rect.left - contentLeft) / contentWidth)),
      y: Math.max(.005, Math.min(.995, (clientY - rect.top - contentTop) / contentHeight)) };
  };
  const beginDragVectorPoint = (e: ReactPointerEvent, a: Annotation, index: number) => {
    if (!frameRef.current || presenting || preview || drawingId) return;
    historyPause.current = true;
    e.preventDefault(); e.stopPropagation(); setAnnotationId(a.id);
    const move = (ev: PointerEvent) => {
      const point = pointFromPointer(ev.clientX, ev.clientY);
      setProject(old => ({ ...old, annotations: old.annotations.map(item => item.id === a.id
        ? { ...item, points: (item.points || []).map((p, i) => i === index ? point : p) } : item) }));
    };
    trackPointer(e,move);
  };
  const insertVectorPoint = (e: ReactMouseEvent<SVGPathElement>, a: Annotation) => {
    if (!frameRef.current || presenting || preview || drawingId || !a.points?.length) return;
    e.preventDefault(); e.stopPropagation();
    const point = pointFromPointer(e.clientX, e.clientY), points = a.points;
    let nearest = 0, best = Infinity;
    for (let i = 0; i < points.length; i++) {
      const p = points[i], q = points[(i + 1) % points.length];
      const dx = q.x - p.x, dy = q.y - p.y;
      const t = Math.max(0, Math.min(1, ((point.x - p.x) * dx + (point.y - p.y) * dy) / Math.max(1e-8, dx * dx + dy * dy)));
      const distance = (point.x - p.x - t * dx) ** 2 + (point.y - p.y - t * dy) ** 2;
      if (distance < best) { best = distance; nearest = i; }
    }
    update({ annotations: project.annotations.map(item => item.id === a.id ? { ...item, points: [...points.slice(0, nearest + 1), point, ...points.slice(nearest + 1)] } : item) });
  };
  const dragBoundary = (e: ReactPointerEvent, which: 'start' | 'end') => {
    if (!timelineRef.current || !selected || !metadata || preview || presenting) return;
    historyPause.current = true;
    e.preventDefault(); e.stopPropagation();
    videoRef.current?.pause();
    const rect = timelineRef.current.getBoundingClientRect(), chapterId = selected.id;
    const move = (ev: PointerEvent) => {
      const raw = Math.max(0, Math.min(metadata.duration, view.from + (ev.clientX - rect.left) / rect.width * span));
      const time = Math.min(metadata.duration,Math.round(raw/frame)*frame);
      setProject(old => ({ ...old, chapters: old.chapters.map(c => {
        if (c.id !== chapterId) return c;
        return which === 'start' ? { ...c, start: Math.min(time, c.end == null ? time : c.end - .1) }
          : { ...c, end: Math.max(time, c.start + .1) };
      }) }));
      seek(time);
    };
    trackPointer(e,move);
  };
  const dragAnnotationBoundary = (e: ReactPointerEvent, which: 'start' | 'end') => {
    if (!timelineRef.current || !selectedAnnotation || !metadata?.duration || preview || presenting) return;
    historyPause.current = true;
    e.preventDefault(); e.stopPropagation(); videoRef.current?.pause();
    const rect = timelineRef.current.getBoundingClientRect(), id = selectedAnnotation.id;
    const move = (ev: PointerEvent) => {
      const raw = view.from+(ev.clientX-rect.left)/rect.width*span;
      const time = Math.max(0,Math.min(metadata.duration,Math.round(raw/frame)*frame));
      setProject(old => ({ ...old, annotations: old.annotations.map(a => a.id !== id ? a : which === 'start'
        ? { ...a, start: Math.min(time, a.end - .1) }
        : { ...a, end: Math.max(time, a.start + .1) }) }));
      seek(which==='end'?Math.max(selectedAnnotation.start,time-frame):time);
    };
    trackPointer(e,move);
  };
  const selectPreviewTime = (time: number) => {
    if (!preview) { seek(time); return; }
    let offset = 0;
    for (let i = 0; i < preview.clips.length; i++) {
      const clip = preview.clips[i], duration = lengthOf(clip,exportSpeed);
      if (time < offset + duration || i === preview.clips.length - 1) {
        const elapsed = Math.max(0,Math.min(duration,time-offset));
        const target = clip.start + Math.max(0,elapsed-(clip.hold||0))*rateOf(clip,exportSpeed);
        const paused = hold ? hold.paused : !playing;
        if (elapsed < (clip.hold||0)) { videoRef.current?.pause();setHold({elapsed,paused,seek:performance.now()}); }
        else { setHold(null); if(!paused) videoRef.current?.play().catch(showError); }
        previewTransition.current = Math.abs((videoRef.current?.currentTime || 0) - target) > .01;
        setPreview({ ...preview, index: i }); seek(target); return;
      }
      offset += duration;
    }
  };
  const startPreview = (cuts=false) => {
    if (!queue.length || invalidQueue) { setFailure('请等待视频读取完成，并检查每段的开始与结束时间。'); return; }
    previewTransition.current = false;
    setLoop(false); setLoopStepId(null);
    const clips = cuts ? transitions(queue,exportSpeed) : parts;
    if (!clips.length) return;
    setPreview({ clips, index: 0, cuts });
    seek(clips[0].start);
    if (clips[0].hold) { videoRef.current?.pause(); setHold({elapsed:0,paused:false}); }
    else videoRef.current?.play().catch(showError);
    setNotice(null); setFailure(null);
  };
  useEffect(()=>{
    if (!hold || hold.paused || !previewClip?.hold) return;
    const start=performance.now()-hold.elapsed*1000;
    const id=setInterval(()=>{
      const elapsed=(performance.now()-start)/1000;
      if (elapsed >= previewClip.hold!) {
        clearInterval(id);setHold(null);videoRef.current?.play().catch(showError);
      } else setHold({elapsed,paused:false,seek:hold.seek});
    },40);
    return ()=>clearInterval(id);
  },[hold?.paused,preview?.index,!!hold,previewClip?.hold,hold?.seek]);
  const stopPreview = () => { setHold(null); if (preview) videoRef.current?.pause(); setPreview(null); previewTransition.current = false; };
  const onVideoTime = (target: HTMLVideoElement) => {
    const time = target.currentTime; setCurrentTime(time);
    if (preview) {
      const clip = preview.clips[preview.index];
      if (!target.seeking && !previewTransition.current && clip && time >= clip.end - .001) {
        if (preview.index + 1 < preview.clips.length) {
          const next = preview.clips[preview.index + 1];
          previewTransition.current = Math.abs(target.currentTime - next.start) > .01; setPreview({ ...preview, index: preview.index + 1 });
          const paused=target.paused&&!target.ended;
          target.currentTime = next.start;
          if(next.hold) {target.pause();setHold({elapsed:0,paused});}
          else if (!paused) target.play().catch(()=>{});
        } else {
          target.pause(); setPreview(null); setNotice('成片预览已播放完毕。确认无误后可导出。');
        }
      }
      return;
    }
    if (loop && loopChapter?.end != null && time >= loopChapter.end) target.currentTime = loopChapter.start;
  };
  // timeupdate may be several frames late. Check the playhead at display cadence near cuts.
  const checkBoundary = useRef<()=>void>(()=>{});
  checkBoundary.current=()=>{
    const v=videoRef.current;
    if (!v || v.paused || v.seeking) return;
    const end = previewClip?.end ?? (loop ? loopChapter?.end : null);
    if (end!=null && v.currentTime >= end-.001) onVideoTime(v);
  };
  useEffect(()=>{
    if (!playing || (!preview && !loop)) return;
    let token:number;
    const tick=()=>{checkBoundary.current();token=requestAnimationFrame(tick)};
    tick(); return ()=>cancelAnimationFrame(token);
  },[playing,!!preview,loop]);
  const openShare = (bundle = false, full = !queue.length) => {
    if (recordingChapter || drawingId || placingTargetId) { setFailure('请先完成当前操作，或按 Esc 取消。'); return; }
    stopPreview(); videoRef.current?.pause(); setBundleDir(''); setFailure(null); setShare({full,bundle,labels:true});
  };
  const generate = async (effectiveMode:'precise'|'quick') => {
    if (!share || !metadata?.duration || (!share.full && (!queue.length || invalidQueue))) return;
    const fullVideo = share.full;
    const clips = fullVideo ? fullClip : queue;
    const options = { title:project.title, chapters:chron, clips, conference:project.conference, intro:share.intro,
      annotations:share.labels?labels:[], mode:effectiveMode, speed:exportSpeed, duration:metadata.duration, fullVideo };
    try {
      setBusy({phase:'准备导出', percent:0}); setFailure(null); setShare(null);
      if (share.bundle) {
        const r = await window.studio.exportBundle(options);
        if (r) { setExportResult(null); setBundleDir(r.dir); }
      } else {
        const r = await window.studio.exportVideo(options);
        if (r) setExportResult({...r,fullVideo});
      }
      setBusy(null);
    } catch(e) { showError(e); }
  };
  const exportFinishedBundle = async () => {
    try {
      setFailure(null); setBusy({ phase: '准备成片演示包', percent: 0 });
      const result = await window.studio.exportBundleFromOutput();
      setBusy(null); if (result) { setExportResult(null);setBundleDir(result.dir); setNotice('已用最终成片生成网页和 PPT'); }
    } catch (error) { showError(error); }
  };
  const makeProxy = async () => {
    try {
      setBusy({ phase: '生成兼容预览', percent: 0 });
      const r = await window.studio.makeProxy();
      setPlaybackURL(r.url);window.studio.probeVideo().catch(showError);setBusy(null); setFailure(null);
      setNotice('已切换到兼容预览。原始视频未更改。');
    } catch (e) { showError(e); }
  };

  useEffect(()=>{
    if (pendingSave.current && !inlineEdit) {pendingSave.current=false;void saveProject()}
  },[inlineEdit]);
  useEffect(()=>{
    if(!presenting||!playing){setQuiet(false);return}
    let timeout:number;
    const show=()=>{setQuiet(false);clearTimeout(timeout);timeout=window.setTimeout(()=>setQuiet(true),2600)};
    show();window.addEventListener('pointermove',show);window.addEventListener('keydown',show);
    return ()=>{clearTimeout(timeout);window.removeEventListener('pointermove',show);window.removeEventListener('keydown',show)};
  },[presenting,playing]);
  useEffect(() => window.studio.onProgress(p => setBusy(old=>old?p:null)), []);
  useEffect(() => window.studio.onEscape(() => setPresenting(false)), []);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  useEffect(() => window.studio.onVideoMetadata(result => {
    if (result.path !== project.videoPath) return;
    setMetadata(result.metadata);
    setProject(old => old.videoPath === result.path ? { ...old, videoMetadata: result.metadata } : old);
  }), [project.videoPath]);
  useEffect(() => {
    if (recoveryStarted.current) return;
    recoveryStarted.current = true;
    setLoadingVideo('正在恢复上次项目…');
    window.studio.recover().then(r => { if (r?.project?.videoPath && !userOpened.current) loadProject(r); }).catch(() => {}).finally(() => setLoadingVideo(null));
  }, []);
  useEffect(() => {
    if (!project.videoPath) return;
    const timer = setTimeout(() => window.studio.autoSave(complete).catch(() => setFailure('自动保存失败，请手动保存项目。')), 500);
    return () => clearTimeout(timer);
  }, [complete]);
  useEffect(() => {
    if (videoRef.current) { videoRef.current.volume = volume; videoRef.current.playbackRate = playRate; }
  }, [volume, playRate, playbackURL]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (guide || e.defaultPrevented || e.isComposing) return;
      const editable = !!target.closest('input:not([type=range]):not([type=checkbox]),textarea,select,[contenteditable="true"]');
      if (share || showAbout || help) { if (e.key === 'Escape') { setShare(null); setShowAbout(false); setHelp(false); } return; }
      if (busy) return;
      const undoKey = !editable && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey;
      if (!presenting && (e.key === 'Escape' || undoKey) && !document.fullscreenElement && !preview) {
        if (drawingId || placingTargetId) {
          e.preventDefault();
          const id = drawingId || placingTargetId!;
          if (redoDrawing.current?.id === id) update({annotations:complete.annotations});
          else if (drawingId || !project.annotations.find(a => a.id === id)?.text) deleteAnnotation(id);
          setDrawingId(null); setPlacingTargetId(null); setFailure(null); setNotice(null); return;
        }
        if (recordingId) { e.preventDefault(); removeChapter(recordingId); setFailure(null); setNotice('已取消本次保留'); return; }
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && videoURL && !presenting) {
        e.preventDefault(); if (inlineEdit) { pendingSave.current=true; target.blur(); } else saveProject(); return;
      }
      if (e.key === 'Escape') {
        if (document.fullscreenElement) { e.preventDefault(); document.exitFullscreen().catch(() => {}); }
        else if (preview) { e.preventDefault(); stopPreview(); }
        else if (presenting) { e.preventDefault(); window.studio.exitFullscreen().catch(() => {}); setPresenting(false); }
        else if (failure) { e.preventDefault(); setFailure(null); }
        else if (document.querySelector('.more-menu[open]')) document.querySelector('.more-menu')?.removeAttribute('open');
        else if (zoom) setZoom(null);
        else if (tab!=='chapters') setTab('chapters');
        else setSelectedId(null);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !editable && !preview && e.key.toLowerCase() === 'z' && !presenting) {
        e.preventDefault(); if (e.shiftKey) redo(); else undo(); return;
      }
      if (!videoURL || editable || e.metaKey || e.ctrlKey || e.isComposing) return;
      if (e.code==='KeyH') {setHidden(true);return;}
      if (!presenting && !preview && !busy) {
        if (!e.repeat && ['t', 'l', 'b', 'r'].includes(e.key.toLowerCase())) {
          e.preventDefault(); addAnnotation(({ t: 'lowerThird', l: 'anatomy', b: 'outline', r: 'region' } as const)[e.key.toLowerCase() as 't' | 'l' | 'b' | 'r']); return;
        }
        if (drawingId && e.key === 'Enter') {
          e.preventDefault();
          if ((selectedAnnotation?.points?.length || 0) >= 3) { setDrawingId(null); setFailure(null); }
          else setFailure('请在画面上至少放置三个轮廓点。');
          return;
        }
        if (drawingId && (e.key === 'Backspace' || e.key === 'Delete')) {
          e.preventDefault(); patchAnnotation({ points: (selectedAnnotation?.points || []).slice(0, -1) }); return;
        }
        if (tab === 'annotations' && annotationId && (e.key === 'Backspace' || e.key === 'Delete')) {
          e.preventDefault(); deleteAnnotation(annotationId); return;
        }
      }
      if (!presenting && !preview && ['Comma','Period'].includes(e.code)) {
        e.preventDefault(); videoRef.current?.pause();
        seek((videoRef.current?.currentTime ?? currentTime) + (e.code==='Period'?frame:-frame)); return;
      }
      const step = e.altKey ? .2 : e.shiftKey ? 1 : 5;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const dir = e.key === 'ArrowLeft' ? -1 : 1;
        selectPreviewTime(Math.max(0, Math.min(maxTime, displayTime + dir * step)));
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault(); setVolume(v => Math.max(0, Math.min(1, v + (e.key === 'ArrowUp' ? .1 : -.1))));
      } else if (e.code === 'Space') {
        e.preventDefault(); togglePlay();
      } else if (e.key.toLowerCase() === 'n' && !presenting && !preview && !e.repeat) {
        e.preventDefault(); addChapter();
      } else if (e.key.toLowerCase() === 'k' && !presenting && !e.repeat) {
        e.preventDefault(); markKeep();
      } else if (e.key.toLowerCase() === 'i' && selected && !presenting && !preview) {
        e.preventDefault(); setBoundary('start');
      } else if (e.key.toLowerCase() === 'o' && selected && !presenting && !preview) {
        e.preventDefault(); setBoundary('end');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useLayoutEffect(()=>{
    if (!sidebarRef.current) return;
    const row = sidebarRef.current.querySelector(presenting ? '.current' : '.selected');
    row?.scrollIntoView({block:'nearest'});
  }, [selectedId, tab, presenting, collapsed, presenting ? activeAtTime?.id : null]);
  useEffect(()=>{
    const reset=()=>setHidden(false);
    const up=(e:KeyboardEvent)=>{if(e.code==='KeyH')reset()};
    window.addEventListener('blur',reset);window.addEventListener('keyup',up);
    return ()=>{window.removeEventListener('blur',reset);window.removeEventListener('keyup',up)};
  },[]);
  const selectedError = selected && metadata && metadata.duration > 0 && (
    selected.start < 0 || selected.start >= metadata.duration ||
    (selected.end != null && (selected.end <= selected.start || selected.end > metadata.duration + .25))
  );
  const rangeStart = selected ? percent(selected.start) : 0;
  const rangeEnd = selected?.end == null ? null : percent(selected.end);
  const annotationRangeStart = selectedAnnotation ? percent(selectedAnnotation.start) : 0;
  const annotationRangeEnd = selectedAnnotation ? percent(selectedAnnotation.end) : 0;
  const annotationDuration = selectedAnnotation ? Math.max(0, selectedAnnotation.end - selectedAnnotation.start) : 0;

  return <div className={'app' + (presenting ? (collapsed?' presenting focus-stage':' presenting') : '') + (quiet ? ' quiet' : '') + (!videoURL?' welcome':'')}
    onDragOver={e => { e.preventDefault(); if (e.dataTransfer.types.includes('Files')) setDragging(true); }}
    onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false); }}
    onDrop={async e => {
      e.preventDefault(); setDragging(false);
      const file = e.dataTransfer.files[0]; if (!file || busy || presenting || share || guide) return;
      try { if (await beforeSwitch()) { setLoadingVideo('正在读取视频信息，大文件可能需要一些时间…'); loadVideo(await window.studio.importDropped(file)); } }
      catch (err) { showError(err); }
      finally { setLoadingVideo(null); }
    }}>
    {dragging && <div className="drop-overlay"><FileVideo size={38}/><strong>松开以导入视频</strong><span>支持 MP4 / MOV</span></div>}
    <header className="topbar" inert={!!busy || !!share || showAbout || help}>
      <div className="brand">{presenting ? <button className="directory" title={collapsed?'显示步骤目录':'隐藏步骤目录'} aria-expanded={!collapsed} onClick={()=>setCollapsed(!collapsed)}><PanelLeft size={18}/></button> : <img className="brand-logo" src={studioLogo} alt="Surgical Studio"/>}
        {presenting ? <h1 title={project.title}>{project.title}</h1> : videoURL || project.videoPath ? <input aria-label="项目标题" title={project.title} value={project.title} onChange={e=>update({title:e.target.value})}/> : <strong>Surgical Studio</strong>}
        {videoURL && !presenting && <button className="save" aria-label="保存项目" title="保存项目 · ⌘S" onClick={saveProject}><Save size={14}/>{savedSnapshot.current===snapshot?'已保存':'保存项目'}</button>}
      </div>
      <div className="top-actions">
        {presenting ? <>
          <button onClick={()=>window.studio.toggleFullscreen()}><Maximize2 size={16}/>全屏演示</button>
          <button onClick={()=>{window.studio.exitFullscreen(); setPresenting(false)}}><X size={16}/>退出演示</button>
        </> : <>


          {videoURL && !preview && <button title="打开新手指南" className="guide-open" onClick={showGuide}><BookOpen size={16}/>指南</button>}
          <details className="more-menu" onBlur={e=>{if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open=false}}>
            <summary title="项目菜单">项目 <ChevronDown size={13}/></summary>
            <div onClick={e=>{e.currentTarget.parentElement!.removeAttribute('open')}}>
              {metadata && <p>{metadata.name}<br/>{metadata.width} × {metadata.height} · {sizeLabel(metadata.size)} · {metadata.videoCodec.toUpperCase()}</p>}
              {videoURL && <><button disabled={!!busy} onClick={openProject}><FolderOpen size={16}/>打开项目</button>
              <button disabled={!!busy} onClick={importVideo}><FolderInput size={16}/>导入视频</button></>}
              <button onClick={relink} disabled={!project.videoPath || !!busy}>重新定位视频</button>
              <button onClick={makeProxy} disabled={!videoURL || !!busy}><RotateCcw size={16}/>生成兼容预览</button>
              <button onClick={showGuide}><BookOpen size={16}/>新手指南</button>
              <button onClick={()=>setHelp(true)}><Keyboard size={16}/>键盘快捷键</button>
              <button onClick={()=>setShowAbout(true)}><Info size={16}/>关于 Surgical Studio</button>
            </div>
          </details>
          {videoURL && <><button aria-label="演示模式" disabled={!videoReady || !!busy || !!recordingId || !!drawingId || !!placingTargetId} onClick={()=>{ stopPreview(); setNotice(null); setCollapsed(false); setPresenting(true) }}><Presentation size={16}/>演示</button>
          <button className="share" disabled={!videoReady || !!busy} onClick={()=>openShare()}><ShareIcon size={15}/>导出与分享</button></>}
        </>}
      </div>
    </header>
    <div className="workspace" inert={!!busy || !!share || showAbout || help}>
      <aside inert={presenting && collapsed} className={presenting?'sidebar':'sidebar inspector'}>
        {presenting ? <div className="session-id"><h2>{project.conference?.meeting||'关键步骤'}</h2>
          <p>{[project.conference?.surgeon,project.conference?.hospital,project.conference?.department].filter(Boolean).join(' · ')}</p></div> : !preview && <div className="tabs">
          <button className={tab==='chapters'?'active':''} onClick={()=>setTab('chapters')}>关键步骤</button>
          <button className={tab==='clips'?'active':''} onClick={()=>setTab('clips')}>成片{queue.length?' '+queue.length:''}</button>
          <button className={tab==='annotations'?'active':''} aria-label="画面标注" onClick={()=>setTab('annotations')}>标注</button>
        </div>}
        {preview ? <div className="panel"><h3>{preview.cuts?'检查衔接':hold?'定格讲解':'成片预览'}</h3>
          {queue.map((c,i)=><button key={c.id} className={'preview-item '+(previewClip?.id===c.id?'active':'')} onClick={()=>{stopPreview();setTab('chapters');setSelectedId(c.id);if(c.id!==previewClip?.id)seek(c.start);setZoom(viewport(metadata!.duration,(c.start+c.end)/2,c.end-c.start+30))}}>{i+1}　{c.name}</button>)}
          <p className="hint">点击步骤可暂停预览，调整这一段。</p></div> : presenting || tab==='chapters' ? <>
        <div className="chapter-list" ref={sidebarRef}>
          {chron.length ? chron.map((c, index) =>
            <div key={c.id} className={'chapter-row' + (activeAtTime?.id === c.id ? ' current' : '') + (selectedId === c.id ? ' selected' : '')}>
              {renamingId === c.id ? <div className="chapter-main editing">
                <span className="chapter-index">{String(index + 1).padStart(2, '0')}</span>
                <span className="chapter-copy"><input className="chapter-rename-input" aria-label={`编辑步骤名称：${c.name}`}
                  defaultValue={c.name} autoFocus onFocus={e => e.currentTarget.select()}
                  onBlur={e => {
                    if (e.currentTarget.dataset.cancelled === 'true') { setRenamingId(null); return; }
                    finishRename(c.id, e.currentTarget.value);
                  }}
                  onKeyDown={e => {
                    if(e.nativeEvent.isComposing)return;
                    if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
                    if (e.key === 'Escape') { e.preventDefault(); e.currentTarget.dataset.cancelled = 'true'; e.currentTarget.blur(); }
                  }}/><small>{fmt(c.start)}{!presenting && (c.end == null ? ' · 跳转点' : ' · 时长 ' + brief(c.end-c.start))}</small></span>
              </div> : <button className="chapter-main" title={c.name} aria-current={activeAtTime?.id===c.id?"step":undefined} onDoubleClick={()=>!presenting && focusClip(c)} onClick={() => jump(c)}>
                <span className="chapter-index">{String(index + 1).padStart(2, '0')}</span>
                <span className="chapter-copy"><strong>{c.name}</strong><small>{fmt(c.start)}{!presenting && (c.end == null ? ' · 跳转点' : ' · 时长 ' + brief(c.end-c.start))}</small></span>
              </button>}
              {!presenting && c.end != null && <label className="keep-choice" title="保留此段，按住 Shift 可连续选择"><input type="checkbox" aria-label={'保留片段 '+c.name} checked={project.selectedChapters.includes(c.id)}
                onChange={e => { if ((e.nativeEvent as MouseEvent).shiftKey) toggleChapterClipRange(index,e.target.checked); else { lastClipChoice.current=index; toggleChapterClip(c.id,e.target.checked); } }}/><Check size={15}/></label>}
              {!presenting && renamingId !== c.id && <button className="rename-step" aria-label={`重命名：${c.name}`} title="直接修改步骤名称"
                onClick={() => setRenamingId(c.id)}><Pencil size={14}/></button>}
            </div>) : presenting ? <div className="empty-chapters">当前视频没有步骤目录</div> :
              <div className="empty-chapters first-steps">
                <strong>想用这段视频做什么？</strong>
                <button onClick={addChapter} disabled={!videoReady}><MapPin size={16}/><span>记住这个位置<small>只记时间，演示时点一下就能跳回来。</small></span></button>
                <button onClick={()=>markKeep()} disabled={!videoReady}><Scissors size={16}/><span>从这里开始剪<small>播放到想结束的地方，再点「结束保留」。</small></span></button>
                <button className="guide-open" onClick={showGuide}>用样片练习 <ArrowRight size={14}/></button>
              </div>}
        </div>
            {selected && !presenting && !preview ? <div className="form-stack step-editor" key={selected.id}><button className="collapse" title="收起步骤详情" onClick={() => setSelectedId(null)}><X size={15}/></button>
              <label className="field step-name"><span>步骤名称</span><input value={selected.name} onChange={e => patchChapter({ name: e.target.value })} placeholder="如：胃网膜右血管处理"/></label>
              <div className="boundary-card">
                <div className="boundary-heading"><span className="step-number">1</span><strong>开始画面</strong><span>{fmtEdit(selected.start)}</span></div>
                <TimeInput label="开始时间" value={selected.start} onChange={n => n != null && patchChapter({ start: n })}/>
                <button aria-label="用当前画面设为开始" title="用当前画面设为开始 · I" className="capture-wide" onClick={() => setBoundary('start')}><MapPin size={15}/>用当前画面设为开始</button>
                <div className="boundary-nudge"><button aria-label="提前 1 秒" onClick={() => nudgeBoundary('start', -1)}>−1s</button><button aria-label="推后 1 秒" onClick={() => nudgeBoundary('start', 1)}>+1s</button></div>
              </div>
              <div className={'boundary-card' + (selected.end == null ? ' pending' : '')}>
                <div className="boundary-heading"><span className="step-number">2</span><strong>结束画面</strong><span>{selected.end == null ? '尚未设置' : fmtEdit(selected.end)}</span></div>
                <TimeInput label="结束时间（可选）" value={selected.end} onChange={n => {
                  if (n != null && selected.id === recordingId) markKeep(n);
                  else patchChapter({ end: n });
                }}/>
                <button aria-label="用当前画面设为结束" title="用当前画面设为结束 · O" className="capture-wide emphasis" onClick={() => setBoundary('end')}><MapPin size={15}/>用当前画面设为结束</button>
                {selected.end != null && <div className="boundary-nudge"><button aria-label="提前 1 秒" onClick={() => nudgeBoundary('end', -1)}>−1s</button><button aria-label="推后 1 秒" onClick={() => nudgeBoundary('end', 1)}>+1s</button></div>}
                {selected.end == null && chron.find(c => c.start > selected.start) && <button className="use-next" onClick={() => patchChapter({ end: chron.find(c => c.start > selected.start)!.start })}>使用下一步骤的开始时间</button>}
              </div>
              <p className="step-state">{selected.id === recordingId ? '正在标记保留片段。播放到结束画面时按 K，或点击上方“用当前画面设为结束”。' : selected.end == null ? '现在是跳转点，可直接用于演示。' : `已标记完整片段 · 时长 ${brief(selected.end - selected.start)}`}</p>
              {selectedError && <p className="inline-warning">时间超出视频范围，或结束早于开始，请检查后再勾选保留。</p>}
              <label className={'include-chapter' + (selected.end == null || selectedError ? ' locked' : '')}>
                <input type="checkbox" checked={project.selectedChapters.includes(selected.id)} disabled={(selected.end == null || !!selectedError) && !project.selectedChapters.includes(selected.id)}
                  onChange={e => toggleChapterClip(selected.id, e.target.checked)}/>
                <span><strong>保留此段</strong><small>{selected.end == null ? '先设置结束画面' : ''}</small></span>
              </label>
              <button className="step-title" disabled={!!project.renderedAnnotations||!!selectedError||!!recordingId} onClick={()=>addAnnotation('title',selected)}>用步骤名称生成标题</button>
              <details className="note-disclosure" open={selected.note ? true : undefined}><summary>讲解备注 <span>只保存在项目中</span></summary>
                <label className="field"><textarea rows={3} value={selected.note || ''} onChange={e => patchChapter({ note: e.target.value })} placeholder="写下现场讲解时要提醒自己的内容"/></label>
              </details>
              <div className="form-actions"><button className="secondary" onClick={() => { jump(selected); videoRef.current?.play().catch(showError); }}><Play size={15}/>播放这一步</button>
                <button className="danger" onClick={() => removeChapter(selected.id)}><Trash2 size={15}/>删除</button></div>
            </div> : null}
        </> : tab==='clips' ? <div className="panel">
            {queue.length > 0 && <div className="queue-section">
              <div className="section-label">成片顺序 · {queue.length} 段</div>
              {queue.map((c, index) => <div className="queue-row" key={c.id}>
                <span className="queue-number">{String(index+1).padStart(2,'0')}</span>
                <button className="queue-name" title={c.name} onClick={() => { setSelectedId(c.id); setTab('chapters'); seek(c.start); focusClip(c); }}>{c.name}</button>
                <small className="queue-length" title={fmtEdit(c.start)+' — '+fmtEdit(c.end)}>{Number.isFinite(c.end)?brief(c.end-c.start):'未设结束'}</small>
                <select className="clip-speed" aria-label={'此段倍速 '+c.name} value={c.speed ?? ''} onChange={e=>update({chapters:project.chapters.map(ch=>ch.id===c.id?{...ch,speed:Number(e.target.value)||undefined}:ch)})}>
                  <option value="">跟随</option>{exportSpeeds.map(v=><option key={v} value={v}>{v}×</option>)}</select>
                <button title="向前移动" onClick={() => moveClip(c.id, -1)} disabled={index === 0}><ArrowUp size={14}/></button>
                <button title="向后移动" onClick={() => moveClip(c.id, 1)} disabled={index === queue.length - 1}><ArrowDown size={14}/></button>
              </div>)}
              <div className="queue-total">原始片段合计 <strong>{missingEnds ? '请补齐结束' : brief(queueDuration)}</strong></div>
            </div>}
            {!queue.length && <div className="selection-empty"><strong>还没有保留片段</strong><span>先在关键步骤中设置开始和结束画面，再勾选保留。</span></div>}
            <button className="add-manual-step" onClick={addClip}><Plus size={15}/>手动输入一个步骤的起止时间</button>
            {queue.length > 0 && invalidQueue && <p className="inline-warning">{!videoReady ? '正在读取原视频，完成后即可预览和导出。' : missingEnds ? '成片列表中有未设置结束画面的步骤，请点它补齐。' : '有片段时间超出视频范围，请检查起止时间。'}</p>}
          <label className="export-speed"><span>导出倍速</span><select aria-label="导出倍速" value={exportSpeed} onChange={e => { const value = Number(e.target.value); setExportSpeed(value); if (value !== 1) setMode('precise'); }}>
            {rates.map(value => <option key={value} value={value}>{+value.toFixed(3)}×</option>)}</select></label>
          <div className="export-duration">预计成片 <strong>{invalidQueue ? '—' : fmt(Math.round(durationOut))}</strong></div>

          {!!queue.length && <div className="goal">
            <label className="field">会议目标时长<input placeholder="例如 05:00" value={goal} onChange={e=>setGoal(e.target.value)}/></label>
            {goal && (customRate ? <button onClick={()=>{setExportSpeed(customRate);setMode('precise')}}>跟随片段采用 {+customRate.toFixed(3)}×</button> : <p className="hint">请检查目标时长。跟随片段可调至 0.5–2 倍，已单独设速的片段保持不变。</p>)}
          </div>}
          {queue.length>1 && <button disabled={invalidQueue} className="check-cuts" onClick={()=>startPreview(true)}>检查衔接<span>前后各 2 秒</span></button>}
        </div> : <div className="panel annotation-panel" ref={annotationPanel}>
            {project.renderedAnnotations && <p className="inline-warning">此视频已烧录标注。若需修改，请打开原始项目再导出。</p>}
            {!project.annotations.length && <div className="selection-empty"><strong>在画面上做讲解</strong><span>按 T 输入文字，或在画面下方选择引线、边界和着色。</span></div>}
            <div className="annotation-list">{project.annotations.map(a => <button key={a.id}
              className={annotationId === a.id ? 'active' : ''} onClick={() => {videoRef.current?.pause();if(a.id!==drawingId && a.id!==placingTargetId){update({annotations:complete.annotations});setDrawingId(null);setPlacingTargetId(null)} setAnnotationId(a.id);seek(a.start); }}>
              <span className={'annotation-list-mark mark-' + (a.style || 'clean')}/><span>{a.text || (a.style === 'outline' ? '虚线边界' : a.style === 'region' ? '区域着色' : '未填写文字')}</span><small>{fmt(a.start)}</small></button>)}</div>
            {selectedAnnotation && !project.renderedAnnotations && <div className="form-stack annotation-editor" key={selectedAnnotation.id}>
              <section className="annotation-timing" aria-label="标注显示时间">
                <div className="annotation-timing-heading"><div><strong>显示时长</strong></div>
                  <b>{annotationDuration < 60 ? `${annotationDuration.toFixed(annotationDuration % 1 ? 1 : 0)} 秒` : fmtEdit(annotationDuration)}</b>
                  <button className="annotation-delete-nearby" aria-label="删除当前标注" title="删除这条文字或区域" onClick={() => deleteAnnotation(selectedAnnotation.id)}><Trash2 size={15}/></button></div>

                <div className="annotation-time-point"><div className="annotation-time-point-head"><em>1</em><strong>出现画面</strong><span>{fmtEdit(selectedAnnotation.start)}</span></div>
                  <TimeInput label="出现时间" value={selectedAnnotation.start} required onChange={n => n != null && setAnnotationStart(n)}/>
                  <button aria-label="用当前画面设为出现" title="用当前画面设为出现" className="annotation-capture" onClick={() => setAnnotationStart(videoRef.current?.currentTime ?? currentTime)}><MapPin size={14}/>用当前画面设为出现</button></div>
                <div className="annotation-duration-choice"><strong>让标注持续</strong><div>{[3, 5, 10].map(seconds => <button key={seconds}
                  className={Math.abs(annotationDuration - seconds) < .05 ? 'active' : ''} onClick={() => setAnnotationDuration(seconds)}>{seconds} 秒</button>)}</div>
                  <label><input type="range" aria-label="标注持续秒数" min="0.5" max="60" step="0.5"
                    style={{'--fill':Math.min(100,Math.max(0,(annotationDuration-.5)/59.5*100))+'%'} as React.CSSProperties} value={Math.max(.5, Math.min(60, annotationDuration))} onChange={e => setAnnotationDuration(Number(e.target.value))}/></label></div>
                <div className="annotation-time-point"><div className="annotation-time-point-head"><em>2</em><strong>消失画面</strong><span>{fmtEdit(selectedAnnotation.end)}</span></div>
                  <TimeInput label="消失时间" value={selectedAnnotation.end} required onChange={n => n != null && setAnnotationEnd(n)}/>
                  <button aria-label="用当前画面设为消失" title="用当前画面设为消失" className="annotation-capture" onClick={() => setAnnotationEnd(videoRef.current?.currentTime ?? currentTime)}><MapPin size={14}/>用当前画面设为消失</button></div>
                {selected?.end != null && <button className="annotation-sync" title={selected.name} onClick={() => { patchAnnotation({ start: selected.start, end: selected.end! }); seek(selected.start); }}>
                  与当前步骤同步 <span>{fmtEdit(selected.start)} — {fmtEdit(selected.end)}</span></button>}
                {metadata && selectedAnnotation.end >= metadata.duration - .05 && <p className="annotation-timing-limit">已显示到片尾</p>}
                {failure && /^(出现时间|消失时间)/.test(failure) && <p className="annotation-timing-error">{failure}</p>}

              </section>
              <div className="freeze">
                <label>定格讲解 <input aria-label="定格秒数" type="number" min={0} max={60} step={1} value={selectedAnnotation.freeze||0} onChange={e=>patchAnnotation({freeze:Math.max(0,Math.min(60,Number(e.target.value)))})}/> 秒</label>
                <div>{[0,3,5].map(n=><button key={n} className={(selectedAnnotation.freeze||0)===n?'active':''} onClick={()=>patchAnnotation({freeze:n})}>{n?n+'s':'关'}</button>)}</div>
              </div>
              {!!selectedAnnotation.freeze && <p className="hint">成片在标注出现时额外静止 {selectedAnnotation.freeze} 秒，期间静音。</p>}
              <button className="reuse" onClick={()=>addAnnotation(selectedAnnotation.style,undefined,selectedAnnotation)}>在当前画面沿用此样式</button>
              {selectedAnnotation.style === 'outline' || selectedAnnotation.style === 'region' ? <>
                <div className="vector-instructions"><strong>{drawingId === selectedAnnotation.id ? '正在画轮廓' : '调整轮廓'}</strong>
                  <p>{drawingId === selectedAnnotation.id ? '沿组织边缘依次点击画面，至少放置三个点。双击或点“完成绘制”。' : '拖动圆点调整边界；双击边线可以增加一个点。'}</p></div>
                <div className="vector-actions">
                  <button onClick={() => { if ((selectedAnnotation.points || []).length < 3) { setFailure('请在画面上至少放置三个轮廓点。'); return; } setDrawingId(null); setFailure(null); }} disabled={drawingId !== selectedAnnotation.id}>完成绘制</button>
                  <button onClick={() => patchAnnotation({ points: (selectedAnnotation.points || []).slice(0, -1) })} disabled={(selectedAnnotation.points?.length || 0)<=(drawingId?0:3)}>撤销上一点</button>
                  <button onClick={() => { redoDrawing.current=selectedAnnotation;patchAnnotation({ points: [] }); setDrawingId(selectedAnnotation.id); }} disabled={!!drawingId}>重画</button>
                </div>
                <div className="annotation-color-choice"><span>标记颜色</span><div>{(['coral', 'teal', 'amber'] as const).map(color => <button key={color}
                  className={(selectedAnnotation.color || 'teal') === color ? 'active' : ''} title={{ coral: '珊瑚红', teal: '青绿色', amber: '暖金色' }[color]}
                  aria-label={{ coral: '珊瑚红', teal: '青绿色', amber: '暖金色' }[color]} style={{ '--annotation-color': annotationPalette[color] } as React.CSSProperties}
                  onClick={() => patchAnnotation({ color })}/>)}</div></div>
                {selectedAnnotation.style === 'region' && <label className="field"><span>区域颜色浓度 · {Math.round((selectedAnnotation.opacity ?? .16) * 100)}%</span>
                  <input type="range" min="7" max="35" style={{'--fill':((selectedAnnotation.opacity??.16)-.07)/.28*100+'%'} as React.CSSProperties} value={Math.round((selectedAnnotation.opacity ?? .16) * 100)} onChange={e => patchAnnotation({ opacity: Number(e.target.value) / 100 })}/></label>}
                <p className="hint">颜色只作画面区分，请以手术画面和讲解判断解剖结构。</p>
              </> : <>
                <label className="field"><span>标注文字</span><textarea rows={2} value={selectedAnnotation.text} placeholder="输入画面说明" maxLength={100} onFocus={e => { if (defaultAnnotationText(e.currentTarget.value)) e.currentTarget.select(); }} onChange={e => patchAnnotation({ text: e.target.value })}/></label>
                <div className="style-choice"><span>文字呈现</span><div className="annotation-presets">
                  <button className={selectedAnnotation.style === 'clean' ? 'active' : ''} onClick={() => patchAnnotation({ style: 'clean' })}><i className="preset-swatch plain"/>纯文字</button>
                  <button className={selectedAnnotation.style === 'lowerThird' ? 'active' : ''} onClick={() => patchAnnotation({ style: 'lowerThird', x:.5, y: .865 })}><i className="preset-swatch lower"/>字幕带</button>
                  <button className={selectedAnnotation.style === 'title' ? 'active' : ''} onClick={() => patchAnnotation({ style: 'title', x: .32, y: .81, size:Math.max(34,selectedAnnotation.size) })}><i className="preset-swatch title"/>步骤标题</button>
                  <button className={selectedAnnotation.style === 'anatomy' ? 'active' : ''} onClick={() => { patchAnnotation({ style: 'anatomy', x: .4, y: .4, targetX: .52, targetY: .52 }); setPlacingTargetId(selectedAnnotation.id); }}><i className="preset-swatch anatomy"/>引线标签</button>
                  {selectedAnnotation.style === 'label' && <button className="active" onClick={() => patchAnnotation({ style: 'clean' })}>旧版样式 · 更新</button>}
                </div></div>
                {selectedAnnotation.style === 'title' && <label className="field"><span>副标题（可选）</span><input value={selectedAnnotation.subtitle || ''} maxLength={80} placeholder="例如：保护胰腺被膜" onChange={e => patchAnnotation({ subtitle: e.target.value })}/></label>}
                <div className="annotation-font-choice"><span>字形</span><div>
                  <button className={(selectedAnnotation.font || 'modern') === 'modern' ? 'active' : ''} onClick={() => patchAnnotation({ font: 'modern' })}>现代黑体</button>
                  <button className={selectedAnnotation.font === 'editorial' ? 'active' : ''} onClick={() => patchAnnotation({ font: 'editorial' })}>学术宋体</button>
                </div></div>
                <label className="field"><span>字体大小 · {selectedAnnotation.size}px</span>
                  <input type="range" min="16" max="72" style={{'--fill':(selectedAnnotation.size-16)/56*100+'%'} as React.CSSProperties} value={selectedAnnotation.size} onChange={e => patchAnnotation({ size: Number(e.target.value) })}/></label>
                <p className="hint">双击画面中的文字可直接编辑，拖动可调整位置。{selectedAnnotation.style === 'anatomy' ? '再拖动引线末端，指向需要讲解的结构。' : '尽量避开关键解剖区域。'}</p>
              </>}

            </div>}

        </div>}
        {!presenting && !preview && <div className="sidebar-footer">
          {videoURL && queue.length ? <button onClick={()=>setTab('clips')}><Check size={15}/>已保留 {queue.length} 段 <span>{invalidQueue?'待检查':brief(queueDuration)}</span></button> : <span>仅本机处理 · 不上传视频</span>}
        </div>}
      </aside>
      <main className="center">
        <div className="video-shell" ref={frameRef} style={{'--ratio':videoRatio} as React.CSSProperties}>
          {playbackURL ? <>
            <video ref={videoRef} src={playbackURL} playsInline preload="metadata"
              onLoadedMetadata={e => {
                const v = e.currentTarget;
                if (playbackURL === videoURL && (!metadata?.fps || metadata?.videoCodec === 'unknown')) window.studio.probeVideo().catch(() => {});
                if (!metadata || (metadata.duration > 0 && metadata.width > 0) || !Number.isFinite(v.duration) || v.duration <= 0) return;
                const next = { ...metadata, duration: v.duration, width: v.videoWidth, height: v.videoHeight };
                setMetadata(next);
                setProject(old => old.videoPath ? { ...old, videoMetadata: next } : old);
              }}
              onTimeUpdate={e => onVideoTime(e.currentTarget)}
              onEnded={() => { if (recordingId && metadata?.duration) markKeep(metadata.duration); }}
              onSeeked={() => { previewTransition.current = false; }}
              onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
              onError={() => setFailure('当前系统播放器无法解码此视频。请在顶部“项目”中生成兼容预览，转换为 H.264。')}
              onClick={togglePlay}/>
            {(guides.x||guides.y) && <div className="guides" style={annotationBounds}>{guides.x&&<i/>}{guides.y&&<b/>}</div>}
            {visibleAnnotations.map(a => {
              const layout=a.style==='title'||a.style==='lowerThird'?captionLayout(a,videoRatio):null;
              const scale=contentWidth/960;
              return <div key={a.id} className="annotation-layer" style={annotationBounds}>
              {(a.style === 'outline' || a.style === 'region') && <svg className="annotation-vector" viewBox="0 0 100 100" preserveAspectRatio="none">
                <path d={contourPath(a.points || [], drawingId !== a.id)}
                  fill={a.style === 'region' && (a.points || []).length >= 3 && drawingId !== a.id ? annotationPalette[a.color || 'teal'] : 'none'}
                  fillOpacity={a.opacity ?? .16} stroke={annotationPalette[a.color || 'teal']} strokeWidth="2" strokeDasharray="7 5" strokeLinejoin="round" vectorEffect="non-scaling-stroke"
                  className="vector-art"/>
                <path d={contourPath(a.points || [], drawingId !== a.id)} fill="none" stroke="transparent" strokeWidth="14" vectorEffect="non-scaling-stroke"
                  className={!presenting && !preview ? 'vector-hit editable' : 'vector-hit'}
                  onPointerDown={e => { if (!presenting && !preview) { e.stopPropagation(); videoRef.current?.pause(); setAnnotationId(a.id); setTab('annotations'); } }} onDoubleClick={e => insertVectorPoint(e, a)}/>
                {annotationId === a.id && !presenting && !preview && tab === 'annotations' && (a.points || []).map((p, index) => <circle key={index}
                  cx={p.x * 100} cy={p.y * 100} r=".7" className="vector-handle" onPointerDown={e => beginDragVectorPoint(e, a, index)}/>)}
              </svg>}
              {a.style === 'anatomy' && <svg className="annotation-leader" viewBox="0 0 100 100" preserveAspectRatio="none">
                <line x1={a.x * 100} y1={a.y * 100} x2={(a.targetX ?? a.x + .08) * 100} y2={(a.targetY ?? a.y + .1) * 100}/>
                <circle className={annotationId === a.id && !presenting ? 'movable' : ''} cx={(a.targetX ?? a.x + .08) * 100} cy={(a.targetY ?? a.y + .1) * 100} r=".65" onPointerDown={e => beginDragTarget(e, a)}/>
              </svg>}
              {a.style !== 'outline' && a.style !== 'region' && <div className={'annotation-overlay annotation-' + (a.style || 'clean') + ' annotation-font-' + (a.font || 'modern') + (annotationId === a.id && tab === 'annotations' && !presenting ? ' active' : '')}
                style={{left:(layout?.x??a.x)*100+'%',top:(layout?.y??a.y)*100+'%',
                  fontSize:(layout?.size??Math.max(16,a.size))*scale,width:layout?layout.width*scale:undefined,
                  letterSpacing:layout?layout.tracking+'em':undefined,
                  backgroundImage:a.style==='lowerThird'?ribbon:undefined}}
                title={!presenting ? '拖动位置 · 双击修改文字' : undefined}
                onPointerDown={e => { if (e.detail < 2 && inlineEdit?.id !== a.id) beginDragAnnotation(e, a); }}
                onDoubleClick={e => { e.stopPropagation(); startInlineEdit(a, 'text'); }}>
                {inlineEdit?.id === a.id && inlineEdit.field === 'text'
                  ? <textarea className="annotation-inline-input" aria-label="画面中编辑标注文字" maxLength={100} placeholder="输入画面说明" autoFocus rows={1} value={inlineEdit.draft} onFocus={e => e.currentTarget.select()}
                    onPointerDown={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}
                    onChange={e => setInlineEdit({ ...inlineEdit, draft: e.target.value })}
                    onBlur={finishInlineEdit} onKeyDown={e => { if (e.nativeEvent.isComposing) return; if (e.key === 'Escape') { e.stopPropagation(); inlineEditCancelled.current = true; e.currentTarget.blur(); } else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.blur(); } }}/>
                  : <span>{(layout?.lines.map(l=>l.row).join('\n')??a.text) || (!presenting ? '双击输入文字' : '')}</span>}
                {a.style === 'title' && (a.subtitle || inlineEdit?.field === 'subtitle') && (inlineEdit?.id === a.id && inlineEdit.field === 'subtitle'
                  ? <input className="annotation-inline-input subtitle" aria-label="画面中编辑副标题" maxLength={80} autoFocus value={inlineEdit.draft} onFocus={e => e.currentTarget.select()}
                    onPointerDown={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}
                    onChange={e => setInlineEdit({ ...inlineEdit, draft: e.target.value })}
                    onBlur={finishInlineEdit} onKeyDown={e => { if (e.nativeEvent.isComposing) return; if (e.key === 'Escape') { e.stopPropagation(); inlineEditCancelled.current = true; e.currentTarget.blur(); } else if (e.key === 'Enter') e.currentTarget.blur(); }}/>
                  : <small onDoubleClick={e => { e.stopPropagation(); startInlineEdit(a, 'subtitle'); }}>{layout?.subs.map(l=>l.row).join('\n')??a.subtitle}</small>)}
              </div>}
            </div>})}
            {placingTargetId && !presenting && tab === 'annotations' && <div className="annotation-draw-surface" style={annotationBounds} onClick={e => {
              const a = project.annotations.find(a => a.id === placingTargetId); if (!a) return;
              const p = pointFromPointer(e.clientX, e.clientY);
              const next = { ...a, targetX: p.x, targetY: p.y, x: Math.max(.15, Math.min(.8, p.x - .15)), y: Math.max(.1, Math.min(.9, p.y - .12)) };
              update({ annotations: project.annotations.map(item => item.id === a.id ? next : item) });
              setPlacingTargetId(null); if (!next.text.trim() || defaultAnnotationText(next.text)) startInlineEdit(next, 'text');
            }}><span>点击解剖结构放置引线落点 · Esc 退出</span></div>}
            {drawingId && !presenting && <div className="annotation-draw-surface" style={annotationBounds}
              onClick={e => {
                const a = project.annotations.find(item => item.id === drawingId);
                if (!a) return;
                if (e.detail >= 2) { if ((a.points || []).length >= 3) setDrawingId(null); return; }
                const point = pointFromPointer(e.clientX, e.clientY);
                update({ annotations: project.annotations.map(item => item.id === drawingId ? { ...item, points: [...(item.points || []), point] } : item) });
              }}>
              <span>点击放点 · Enter 完成 · 退格撤销一点 · Esc 退出</span>
            </div>}
            {metadata && metadata.duration <= 0 && <div className="video-wait">
              <span className="loading-spinner"/><strong>正在读取原视频</strong>
              <span>外接盘或大文件可能需要一些时间。若持续无画面，可将视频复制到电脑后点击“重新定位视频”。</span>
            </div>}
          </> : <div className="video-empty"><img src={studioLogo} width={88} alt=""/>
            <h2>从一段手术视频开始</h2>
            <p>拖入 MP4 或 MOV 文件，开始记录关键步骤。</p>
            <div className="welcome-actions"><button className="primary" aria-label="导入视频" onClick={importVideo}><FolderInput size={17}/>选择本地视频</button>
            <button onClick={openProject}><FolderOpen size={17}/>打开项目</button></div>
            <button className="guide-start" onClick={showGuide}><BookOpen size={16}/>第一次使用？用样片练习剪辑<ArrowRight size={15}/></button>
            <span className="local-note">仅在本机处理视频</span>
            <span>用于教学或交流前，请遵守所在机构的患者隐私与影像使用规定。</span>
          </div>}
        </div>

        {preview && <div className="preview-strip">
          <div className="preview-badge"><Eye size={15}/>{preview.cuts?'检查衔接':hold?'定格讲解':'成片预览'}</div>
          <span>第 {preview.cuts? Math.floor(preview.index/2)+1:(previewClip?.group??preview.index) + 1} / {preview.cuts?preview.clips.length/2:queue.length} {preview.cuts?'处':'段'} · {previewClip?.name}</span>
          <span className="preview-duration">{+playRate.toFixed(3)}× · 总长 {brief(previewTotal)}</span>
          <button onClick={stopPreview}><X size={15}/>结束预览</button>
        </div>}
        <div className="player-controls">
          {!presenting && <output className="seek-hint" aria-hidden="true" ref={hoverClock}/>}
          <div className="timeline" ref={timelineRef} onPointerMove={e=>{
            const tip=hoverClock.current;
            if(!tip||!metadata?.duration)return;
            const rect=e.currentTarget.getBoundingClientRect();
            const fraction=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width));
            tip.value=fmtEdit(view.from+fraction*span);
            tip.style.setProperty('--at',fraction*100+'%');
          }} onWheel={e=>{
            if (preview || presenting || !videoReady) return;
            const delta=e.deltaY||e.deltaX;
            const size=span*Math.exp(Math.max(-1,Math.min(1,delta*.008)));
            setZoom(size>=maxTime ? null : viewport(maxTime,currentTime,size));
          }}>
            {!presenting && !preview && !!metadata?.duration && queue.filter(c => Number.isFinite(c.end)).map(c => <div key={c.id} className="keep-range"
              title={`保留：${c.name} ${fmtEdit(c.start)}—${fmtEdit(c.end)}`}
              style={{ left: percent(c.start) + '%', width: (c.end - c.start) / span * 100 + '%' }}/>) }
            {!preview && !!metadata?.duration && recordingChapter && currentTime > recordingChapter.start && <div className="keep-range recording"
              title="正在保留" style={{ left: percent(recordingChapter.start) + '%', width: (currentTime - recordingChapter.start) / span * 100 + '%' }}/>}
            {!presenting && selected && tab !== 'annotations' && !!metadata?.duration && !preview && rangeEnd != null && <div className="selected-range"
              style={{ left: rangeStart + '%', width: Math.max(0, rangeEnd - rangeStart) + '%' }}/>}
            {!presenting && selectedAnnotation && tab === 'annotations' && !!metadata?.duration && !preview && <div className="annotation-time-range"
              title={`此标注从 ${fmtEdit(selectedAnnotation.start)} 显示到 ${fmtEdit(selectedAnnotation.end)}`}
              style={{ left: annotationRangeStart + '%', width: Math.max(0, annotationRangeEnd - annotationRangeStart) + '%' }}/>}
            <input type="range" aria-label={preview ? '精选预览进度' : '播放进度'} min={view.from} max={view.to} step=".001"
              value={Math.min(displayTime, maxTime)} disabled={!videoURL || !metadata?.duration} onChange={e => selectPreviewTime(Number(e.target.value))}/>
            {preview ? preview.clips.slice(0, -1).map((clip, i) => {
              const end = runtime(preview.clips.slice(0,i+1), exportSpeed);
              return <span key={i} className="preview-cut-mark" style={{ left: end / previewTotal * 100 + '%' }}/>;
            }) : <>
              {!!metadata?.duration && chron.map(c => <button key={c.id} className="timeline-mark"
                title={c.name + ' · ' + fmt(c.start)}
                style={{ left: percent(c.start) + '%' }}
                onClick={() => jump(c)}/>)}
              {!presenting && selected && tab !== 'annotations' && !!metadata?.duration && <button className="range-handle start" title="拖动调整开始位置"
                style={{ left: rangeStart + '%' }} onPointerDown={e => dragBoundary(e, 'start')} aria-label="调整开始位置"/>}
              {!presenting && selected && tab !== 'annotations' && !!metadata?.duration && rangeEnd != null && <button className="range-handle end" title="拖动调整结束位置"
                style={{ left: rangeEnd + '%' }} onPointerDown={e => dragBoundary(e, 'end')} aria-label="调整结束位置"/>}
              {!presenting && selectedAnnotation && tab === 'annotations' && !!metadata?.duration && <button className={'annotation-range-handle start' + (annotationRangeEnd - annotationRangeStart < 3 ? ' compact' : '')}
                aria-label="拖动标注出现时间" title="拖动调整标注出现时间"
                style={{ left: annotationRangeStart + '%' }} onPointerDown={e => dragAnnotationBoundary(e, 'start')}/>}
              {!presenting && selectedAnnotation && tab === 'annotations' && !!metadata?.duration && <button className={'annotation-range-handle end' + (annotationRangeEnd - annotationRangeStart < 3 ? ' compact' : '')}
                aria-label="拖动标注消失时间" title="拖动调整标注消失时间"
                style={{ left: annotationRangeEnd + '%' }} onPointerDown={e => dragAnnotationBoundary(e, 'end')}/>}
            </>}
          </div>
          <div className="control-line">
              <span className="timecode">{zoom && !preview && !presenting?fmtEdit(displayTime):fmt(displayTime)} <span>/ {fmt(preview ? previewTotal : metadata?.duration || 0)}</span></span>
            <div className="transport">
              <button className="icon-btn" title="后退 10 秒" onClick={() => selectPreviewTime(displayTime - 10)} disabled={!videoURL}><RotateCcw size={21}/><span>10</span></button>
              <button className="play-button" title={(hold?!hold.paused:playing) ? '暂停' : '播放'} onClick={togglePlay} disabled={!videoURL}>
                {(hold?!hold.paused:playing) ? <Pause size={18} fill="currentColor"/> : <Play size={18} fill="currentColor"/>}
              </button>
              <button className="icon-btn" title="前进 10 秒" onClick={() => selectPreviewTime(displayTime + 10)} disabled={!videoURL}><RotateCw size={21}/><span>10</span></button>

            </div>
            <div className="control-right">
              {!preview && !presenting && videoReady && <>
                {zoom && <><button title="上一帧 · ," onClick={()=>{videoRef.current?.pause();seek(currentTime-frame)}}>‹</button>
                <button title="下一帧 · ." onClick={()=>{videoRef.current?.pause();seek(currentTime+frame)}}>›</button></>}
                <button title="滚轮缩放时间轴 · 逗号和句号逐帧" onClick={()=>setZoom(zoom?null:viewport(maxTime,currentTime,Math.min(30,maxTime/2)))}>{zoom?'全览 · '+Math.round(span)+'s':'局部放大 ＋'}</button>
              </>}
              <button className={'icon-btn' + (loop ? ' on' : '')} title={loop && loopChapter ? `停止循环：${loopChapter.name}` : availableLoopStep ? `循环播放：${availableLoopStep.name}` : '当前步骤需设置结束时间后才可循环'}
                onClick={() => {
                  if (loop) { setLoop(false); setLoopStepId(null); }
                  else if (availableLoopStep) { setLoopStepId(availableLoopStep.id); setLoop(true); }
                }} disabled={(!availableLoopStep && !loop) || !!preview}><Repeat2 size={18}/></button>
              {!preview && <select aria-label="播放速度" value={speed} onChange={e => setSpeed(Number(e.target.value))} disabled={!videoURL}>
                {[.5, 1, 1.5, 2].map(value => <option key={value} value={value}>{+value.toFixed(3)}×</option>)}
              </select>}
              <button className="volume-icon" title={volume?'静音':'恢复声音'} onClick={()=>{
                if(volume){lastVolume.current=volume;setVolume(0)}else setVolume(lastVolume.current)
              }}>{volume?<Volume2 size={17}/>:<VolumeX size={17}/>}</button>
              <input className="volume" type="range" aria-label="音量" min="0" max="1" step=".01"
                style={{'--fill':volume*100+'%'} as React.CSSProperties} value={volume} onChange={e => setVolume(Number(e.target.value))}/>
              <button className="icon-btn" title={presenting?"仅画面全屏":"视频全屏"} onClick={() => frameRef.current?.requestFullscreen().catch(showError)} disabled={!videoURL}><Maximize2 size={18}/></button>
            </div>
          </div>
        </div>
        {!presenting && videoURL && !preview && <div className="quick-actions">
          {tab === 'annotations' ? <>
            <div className="annotation-tools">
              <button title="文字标注 · T" onClick={() => addAnnotation('lowerThird')} disabled={!videoURL || !!project.renderedAnnotations}><Baseline size={17}/>文字标注<kbd>T</kbd></button>
              <button title="新建引线标签 · L" onClick={() => addAnnotation('anatomy')} disabled={!videoURL || !!project.renderedAnnotations}><MousePointer2 size={16}/>引线标签<kbd>L</kbd></button>
              <button title="虚线边界 · B" onClick={() => addAnnotation('outline')} disabled={!videoURL || !!project.renderedAnnotations}><Spline size={17}/>虚线边界<kbd>B</kbd></button>
              <button title="区域着色 · R" onClick={() => addAnnotation('region')} disabled={!videoURL || !!project.renderedAnnotations}><Blend size={16}/>区域着色<kbd>R</kbd></button>
            </div>

          <button title="按住 H 对照原始画面" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);setHidden(true)}} onLostPointerCapture={()=>setHidden(false)}>对照 <kbd>H</kbd></button>
          <button className="primary finish" onClick={()=>setTab('chapters')} disabled={!!drawingId || !!placingTargetId}>完成标注</button>
          </> : <>
          <button className={'primary keep-action'+(recordingChapter?' recording':'')} onClick={()=>{if(keptHere&&!recordingChapter){setTab('chapters');setSelectedId(queue.find(c=>currentTime>=c.start&&currentTime<c.end)!.id)}else markKeep()}} disabled={!!busy}>
            <Scissors size={16}/>{recordingChapter?'结束保留':keptHere?'调整本段':'开始保留'}{(!keptHere||recordingChapter)&&<kbd>K</kbd>}</button>
          <span className={'keep-status'+(recordingChapter?' marking':keptHere?' retained':'')}>{recordingChapter?(playing?'正在保留 '+fmt(Math.max(0,currentTime-recordingChapter.start)):'播放或拖动到结束位置'):keptHere?'此处已保留':'此处未保留'}</span>
          {recordingChapter ? <button onClick={()=>{removeChapter(recordingChapter.id);setNotice(null)}}>取消 <kbd>Esc</kbd></button> : <>
            <button aria-label="标记关键步骤" onClick={addChapter}><Plus size={16}/>记位置<kbd>N</kbd></button>
            <button aria-label="添加画面说明" onClick={()=>addAnnotation()} disabled={!!project.renderedAnnotations}><Captions size={16}/>标注<kbd>T</kbd></button>
          </>}
          <button className="preview-button" disabled={!queue.length||invalidQueue||!!recordingChapter} onClick={()=>startPreview()} aria-label={'预览这 '+queue.length+' 段'}><Play size={15}/>{queue.length?'预览这 '+queue.length+' 段':'预览成片'}</button>
          </>}
        </div>}
        {failure && <div className="message error"><AlertCircle size={17}/><span>{failure}</span><button onClick={() => setFailure(null)}><X size={15}/></button></div>}
        {notice && !failure && !presenting && <div className="message success"><Check size={17}/><span>{notice}</span><button onClick={() => setNotice(null)}><X size={15}/></button></div>}
        {bundleDir && !presenting && <div className="export-result">
          <strong>演示包已生成</strong><button onClick={()=>window.studio.openFile(bundleDir).catch(showError)}>打开文件夹</button>
          <button onClick={()=>setBundleDir('')} aria-label="关闭结果"><X size={15}/></button></div>}
        {exportResult && !presenting && <div className="export-result">
          <div><strong>{exportResult.fullVideo ? '完整视频已生成' : '成片已生成'}</strong><span>{exportResult.metadata.name} · {fmt(exportResult.metadata.duration)}</span></div>
          <button title="关闭导出结果" onClick={()=>setExportResult(null)}><X size={15}/></button><button onClick={() => window.studio.openFile(exportResult.output).catch(showError)}><Play size={15}/>查看最终成片</button>
          <button onClick={exportFinishedBundle} disabled={!!busy}><Presentation size={15}/>用成片生成网页与 PPT</button>
          <button onClick={() => window.studio.reveal(exportResult.output)}><ExternalLink size={15}/>在 Finder 中显示</button>
        </div>}
      </main>

    </div>
    {guide && <Guide hasVideo={!!videoURL} close={()=>setGuide(false)} begin={()=>{setGuide(false);if(!videoURL)void importVideo()}}/>}
    {help && <div className="about-backdrop" onClick={()=>setHelp(false)}><div className="about-dialog" role="dialog">
      <h2>键盘快捷键</h2><p>空格　播放或暂停<br/>← →　前后 5 秒，按住 Shift 调整 1 秒<br/>逗号 / 句号　按平均帧率前后一步<br/>K　开始或结束保留　　N　记位置<br/>I / O　设置开始或结束<br/>T　文字　L　引线　B　边界　R　着色<br/>按住 H　暂时隐藏标注<br/>⌘S　保存　⌘Z　撤销　⇧⌘Z　重做<br/>Esc　取消当前操作</p>
      <button className="primary" onClick={()=>setHelp(false)}>知道了</button></div></div>}
    {share && <Share project={project} choice={share} change={setShare} update={update}
      clips={queue} duration={brief(shareTime)} valid={share.full||!invalidQueue && !!queue.length}
      rates={rates} setRate={setExportSpeed} currentTime={currentTime} total={metadata!.duration}
      mode={mode} setMode={setMode} generate={generate}/>}
    {busy && <div className="job-banner"><div className="job-details"><strong>{busy.phase}</strong><span>{busy.percent}%</span></div>
      <div className="progress"><div style={{ width: busy.percent + '%' }}/></div>
      <button onClick={() => window.studio.cancelJob()}>取消任务</button></div>}
    {loadingVideo && <div className="loading-video" role="status"><span className="loading-spinner"/>{loadingVideo}</div>}
    {showAbout && <div className="about-backdrop" onClick={() => setShowAbout(false)}><div className="about-dialog" role="dialog" aria-label="关于 Surgical Studio" onClick={e => e.stopPropagation()}>
      <button className="about-close" aria-label="关闭关于窗口" onClick={() => setShowAbout(false)}><X size={18}/></button>
      <div className="about-mark"><img className="brand-logo" src={studioLogo} alt=""/></div>
      <h2>Surgical Studio</h2><p>为手术教学与学术分享而设计的本地视频工作台</p>
      <div className="about-credit"><span>产品创意与设计</span><strong>张洞铭 · Dongming Zhang</strong></div>
      <small>本地处理视频 · 不上传手术影像 · Surgical Studio 2.0 · Mac</small>
    </div></div>}
  </div>;
}
