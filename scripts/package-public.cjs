const {build,Platform,Arch}=require('electron-builder');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const path=require('node:path');
const output=path.join('release',require('../package.json').version);
const app=path.join(output,'mac-arm64/Surgical Studio.app');
const media=['ffmpeg','ffprobe','FFmpeg-COPYING.txt','x264-COPYING.txt'];
if(process.platform!=='darwin'||process.arch!=='arm64')throw Error('Use an Apple Silicon Mac');
for(const file of media)fs.accessSync(path.join('release/media',file),fs.constants.R_OK);
async function pack(){
  const notices=[];
  for(const [dir,pkg] of Object.entries(require('../package-lock.json').packages)){
    if(!dir||pkg.dev||!fs.existsSync(dir))continue;
    const name=dir.split('node_modules/').at(-1);
    const files=fs.readdirSync(dir).filter(f=>/^(licen[cs]e|notice|copying)(\.|$)/i.test(f));
    if(name.includes('sharp-libvips')) files.push('README.md');
    const licenses=files.filter(f=>fs.statSync(path.join(dir,f)).isFile()).map(f=>fs.readFileSync(path.join(dir,f),'utf8'));
    notices.push([name+' '+pkg.version+'   '+(pkg.license||''), ...licenses].join('\n'));
  }
  fs.writeFileSync('release/THIRD-PARTY.txt',notices.join('\n\n------------------\n\n'));
  await build({targets:Platform.MAC.createTarget(['dir'],Arch.arm64),config:{
    ...require('../package.json').build,directories:{output},extraResources:[
      {from:'release/media',to:'media',filter:media},
      {from:'release/THIRD-PARTY.txt',to:'THIRD-PARTY.txt'},
      {from:'THIRD-PARTY.md',to:'THIRD-PARTY.md'}
    ]
  }});
  const run=(cmd,...args)=>execFileSync(cmd,args,{stdio:'inherit'});
  for(const file of ['ffmpeg','ffprobe'])run('codesign','--force','--sign','-',path.join(app,'Contents/Resources/media',file));
  run('codesign','--force','--deep','--sign','-',app);
  run('codesign','--verify','--strict','--deep',app);
  await build({targets:Platform.MAC.createTarget(['dmg'],Arch.arm64),prepackaged:path.resolve(app),config:{
    ...require('../package.json').build,directories:{output},dmg:{
      title:'Surgical Studio',artifactName:'Surgical-Studio-Mac.dmg',writeUpdateInfo:false,
      background:'assets/installer.png',iconSize:104,window:{width:580,height:350},
      contents:[{x:145,y:176,type:'file'},{x:435,y:176,type:'link',path:'/Applications'}]
    }
  }});
}
pack().catch(err=>{console.error(err);process.exitCode=1});
