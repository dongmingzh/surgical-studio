# 构建与测试

开发环境使用 Apple Silicon Mac、Node.js 24、Xcode Command Line Tools、Python 3、FFmpeg 和 FFprobe。开发和测试需要系统 FFmpeg，建议用 Homebrew 安装支持 libx264 的版本。

```bash
npm ci
npm run build
npm start
```

## 源码与验证

| 路径 | 内容 |
|---|---|
| src/App.tsx、Share.tsx | 编辑、播放和导出确认 |
| src/timeline.mts、electron/holds.mjs | 倍速、衔接、定格和时间换算 |
| electron/main.cjs、preload.cjs | 本机文件访问、项目、任务控制 |
| electron/media.cjs | FFmpeg、FFprobe、标注渲染 |
| electron/presentation.cjs、player.html、slides.cjs | 演示包、网页与幻灯片 |
| tests、scripts | 媒体测试和 Electron 实机流程 |

```bash
npm run build
npm test
npm run test:ui
npm run test:v2
npm run test:guide
# 本机开发版复测（使用系统 FFmpeg）
npm run pack:mac
export STUDIO_PACKAGED_APP='release/v2/mac-arm64/Surgical Studio.app/Contents/MacOS/Surgical Studio'
npm run test:v2
npm run test:ui
```

先运行 npm test，以生成其余测试使用的本地合成样片。npm run dev 用于前端开发。重新生成内置练习素材可执行 node scripts/make-practice.cjs。

## 制作含 FFmpeg 的 Mac 下载版

```bash
bash scripts/build-media-mac.sh
npm run pack:release
```

构建脚本下载并核对固定版本的 FFmpeg、x264 和 pkgconf 源码，在临时目录中编译，不向系统目录写入工具。应用按环境变量 SURGICAL_STUDIO_FFMPEG_DIR、应用内置的 media 文件夹、Homebrew 与 PATH 的顺序查找程序。

应用与 Surgical-Studio-Mac.dmg 位于 release/<版本号>，仅作本地临时签名，未做 Apple 公证。分发时同时提供 [第三方说明](../THIRD-PARTY.md) 中的对应源码和许可文件。不要将项目恢复文件、原始视频、演示包或 test-artifacts 目录提交到公开仓库。
