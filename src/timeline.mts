import type { Clip } from './types';

export const rateOf = (clip:Clip, base:number) => clip.speed ?? base;
export const lengthOf = (clip:Clip, base:number) => (clip.hold||0) + (clip.end - clip.start) / rateOf(clip, base);
export const runtime = (clips:Clip[], base:number) => clips.reduce((total,clip)=>total+lengthOf(clip,base),0);

// Show up to two seconds on either side of each cut at the delivery rate.
export function transitions(clips:Clip[], base:number) {
  return clips.slice(1).flatMap((right,i)=>{
    const left=clips[i];
    return [
      {...left, start:Math.max(left.start,left.end-2*rateOf(left,base))},
      {...right, end:Math.min(right.end,right.start+2*rateOf(right,base))},
    ];
  });
}

export function rateForTarget(clips:Clip[], target:number) {
  const fixed = runtime(clips.filter(c=>c.speed!=null),1)+clips.filter(c=>c.speed==null).reduce((s,c)=>s+(c.hold||0),0);
  const flexible = clips.filter(c=>c.speed==null).reduce((s,c)=>s+c.end-c.start,0);
  if (!flexible || target <= fixed) return null;
  const rate = flexible / (target - fixed);
  return rate >= .5 && rate <= 2 ? Math.round(rate*100000)/100000 : null;
}

export function viewport(duration:number, at:number, span:number) {
  const size=Math.min(duration,Math.max(1,span));
  const from=Math.max(0, Math.min(at-size/2,duration-size));
  return {from,to:from+size};
}
