// Generates the local practice movie with geometry only. No patient footage or audio.
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const sharp=require('sharp');
const fps=24;
function draw(t){
  const phase=Math.min(2,Math.floor(t/4));
  const color=['#ff8191','#7aead2','#94b5ff'][phase];
  const wave=(x,j)=>128+Math.sin(x*.007-t*1.2+j*.045)*52+Math.cos(x*.013+t*.74)*24+(j-15)*3;
  const head=t/12*1440;
  const paths=Array.from({length:31},(_,j)=>{
    const points=Array.from({length:241},(_,i)=>i*6+','+wave(i*6,j).toFixed(1)).join(' ');
    return '<polyline points="'+points+'" stroke="'+color+'" stroke-opacity="'+(j===15?1:.14+.26*Math.cos((j-15)*.1))+'" stroke-width="'+(j===15?2:1)+'" fill="none"/>';
  });
  return '<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="288"><rect width="1440" height="288" fill="#121319"/>'+paths.join('')+
    '<circle cx="'+head+'" cy="'+wave(head,15)+'" r="18" fill="'+color+'" fill-opacity=".28"/><circle cx="'+head+'" cy="'+wave(head,15)+'" r="7" fill="#fff"/></svg>';
}
(async()=>{
 const ff=spawn('ffmpeg',['-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1440x288','-r',String(fps),'-i','pipe:0','-an','-map_metadata','-1','-pix_fmt','yuv420p','-c:v','libx264','-crf','19','-g','24','-movflags','+faststart','assets/practice.mp4'],{stdio:['pipe','inherit','inherit']});
 const done=once(ff,'close');
 for(let i=0;i<12*fps;i++){
   const frame=await sharp(Buffer.from(draw(i/fps))).removeAlpha().raw().toBuffer();
   if(!ff.stdin.write(frame)) await once(ff.stdin,'drain');
 }
 ff.stdin.end();if((await done)[0]!==0)throw Error('practice video build failed');
})();
