<p align="center"><img src="docs/images/icon.svg" width="80" alt=""></p>
<h1 align="center">Surgical Studio</h1>
<p align="center"><strong>给外科医生的 Mac 手术视频剪辑与演示工具</strong></p>
<p align="center">两小时的录像，会上只讲五分钟。<br>标出要讲的步骤，台上点一下就能跳到那一幕。<br>需要交视频？选好几段，加上讲解，直接导出。</p>

<p align="center"><a href="https://github.com/dongmingzh/surgical-studio/releases/download/v2.0.0/Surgical-Studio-Mac.dmg"><img src="docs/images/download.png" width="204" alt="下载 Mac 版 DMG"></a></p>
<p align="center"><a href="https://github.com/dongmingzh/surgical-studio/releases/download/v2.0.0/Surgical-Studio-Mac.dmg">直接下载 2.0</a> · Apple M 系列芯片 · macOS 13 及以上 · 约 137 MB<br>未经 Apple 公证 · <a href="docs/install.md">首次打开说明</a> · <a href="https://dongmingzh.github.io/surgical-studio/#assistant">复制给 AI 帮我装</a> · <a href="https://dongmingzh.github.io/surgical-studio/">看交互演示</a></p>

![实际工作台。原片 20 分钟，左侧有五个步骤，打勾的三段合计五分钟。点击步骤可跳转，下方可以直接预览。](docs/images/studio.jpg)

<p align="center">中文界面　·　无需注册　·　视频在本机处理　·　保留原片</p>

## 第一次用，跟着样片剪一段

1. **下载。** 点上方红色按钮。只要 `Surgical-Studio-Mac.dmg` 这一个文件，不必下载源码或另装视频工具。
2. **拖进去。** 双击 DMG，把左边的应用拖到右边的「应用程序」。复制好后，从「应用程序」打开 Surgical Studio。
3. **试着剪。** 点「第一次使用？用样片练习剪辑」。点「开始保留」，几秒后点「结束保留」，再点「预览这 1 段」。这就是剪一段的完整过程。

如果 Mac 提示无法验证开发者，请先看[安装与安全说明](docs/install.md)。支持 Apple 芯片的 Mac，暂不提供 Intel Mac、Windows 和手机版安装包。

**想让 AI 帮忙？** 把下面整段发给 WorkBuddy 或 ChatGPT。没有电脑操作权限的助手也可以一步一步教你装。

```text
请按这份说明帮我安装 Surgical Studio。先检查我的 Mac 是否兼容，下载后核对文件。遇到系统授权请停下来让我确认，不要读取我的视频。如果你不能操作电脑，请一步一步带我安装。
https://raw.githubusercontent.com/dongmingzh/surgical-studio/main/docs/install.md
```

## 拿自己的录像，按需要选一种做法

把 MP4 或 MOV 拖进窗口。空格播放或暂停，左右方向键前后跳 5 秒。接下来，只需分清两个动作。

| 想做的事 | 点哪里 | 结果 |
| --- | --- | --- |
| 汇报时能回到这里 | **记位置**，或按一次 <kbd>N</kbd> | 目录里多一个可点击的步骤，不用设结束时间 |
| 这段要放进短片 | **开始保留 → 结束保留**，或按两次 <kbd>K</kbd> | 目录里多一个带勾的步骤，这一段会进入成片 |

### 讲到哪一步，就播哪一步

提前记下几个位置，把鼠标移到左侧步骤上，点铅笔改名。上台时点右上角「演示」，再点步骤名。**暂停时跳转，画面仍会停住**，方便先讲解再播放。只在这台 Mac 上讲，不用等视频导出。

### 20 分钟的录像，怎样剪到 5 分钟？

比如上图里有 5 个步骤，会上只放其中 3 段。在每段的开头和结尾各按一次 <kbd>K</kbd>，中间跳过的部分就不会进入短片。按错了，在结束前按 <kbd>Esc</kbd> 放弃这一段，结束后按 <kbd>⌘ Z</kbd> 撤销。

![原片 01:10 到 02:10、06:20 到 08:20、15:00 到 17:00，三段按顺序拼成 5 分钟。](docs/images/timeline.png)

- **想换顺序**，点左栏「成片」，用上下箭头调整。点「预览这 3 段」就能连着看，不用等导出。
- **只担心剪接处不自然**，点「检查衔接」。只播放每个接头前后各最多 2 秒。
- **临时被压缩了发言时间**，在「成片」里填会议目标时长，例如 `04:00`，再点建议倍速。关键步骤可单独选 1×，让其他片段加速。

### 学生没看清？停下来，指给他看

暂停后按 <kbd>T</kbd> 输入字幕，按 <kbd>L</kbd> 在画面上点出引线落点。双击改字，拖动换位置，在左侧选显示几秒。也可以按 <kbd>B</kbd> 画虚线、按 <kbd>R</kbd> 给区域上色。按住 <kbd>H</kbd> 临时隐藏标注，看看有没有挡住术野。

![三种实际标注效果，分别是步骤标题、引线和讲解字幕](docs/images/annotations.jpg)

镜头很快就移开时，可以把「定格讲解」设为 3 秒。预览成片或带标注导出时，画面会多停 3 秒。这段时间静音。标注不会自动跟着组织移动。

### 做完了，该发哪个文件？

右上角点 **导出与分享**，先看范围和预计时长。只交这三段就选 **仅保留的 3 段**。选择「完整视频」会把其余画面也导出。分享前完整看一遍导出的文件。

| 场景 | 怎么选 |
| --- | --- |
| 交给会务组、发给同行 | 选 **MP4**，需要字幕时开启「画面标注」，建议用精准模式。发生成的视频即可。 |
| 想在 PowerPoint 里点步骤跳转 | 选 **演示包**。复制整个文件夹，里面有可编辑的 PPT、网页、视频和启动程序。 |
| 明天还要接着剪 | 按 **⌘ S** 保存项目。保留原片，下次「打开项目」选择 JSON。项目可能含私人备注，请留在本机。 |

<img src="docs/images/cover.jpg" width="49%" alt="软件生成的可编辑 PPT 封面"> <img src="docs/images/steps.jpg" width="49%" alt="幻灯片中的可点击手术步骤目录">

**带去会场前**，在装有 Python 3 的会议电脑上运行包内的「启动演示.command」（Mac）或「Start Presentation.bat」（Windows），保持启动窗口打开，再在 PPT 放映时点步骤。请提前试播。现场限制脚本或链接时，直接播放包里的 `video.mp4`。

## 常见问题

<details>
<summary><strong>怎么判断我的 Mac 能不能用？下载后打不开呢？</strong></summary>

点苹果菜单 → 关于本机。查看芯片是否为 Apple M 系列、系统版本是否至少为 macOS 13。此版本只有本地签名，未经 Apple 公证。请按[安装指南](docs/install.md)核对来源和文件。遇到损坏或恶意软件警告请停止安装。

</details>
<details>
<summary><strong>视频打不开、剪得不准，或者原片搬家了？</strong></summary>

- 播放器无法解码时，从「项目」选择「生成兼容预览」。会另外占用磁盘空间，导出仍读取原片。
- 双击步骤放大时间轴，拖动蓝色手柄调整边界。逗号、句号按平均帧率前后微调。快速导出的边界可能有偏差，重要片段请选精准模式。
- 原片移动后，在「项目」里重新定位视频，再保存项目。

</details>
<details>
<summary><strong>录像会上传吗？图片是病例吗？</strong></summary>

应用在本机处理视频，不需要 AI 服务。以上为实机截图和导出示例，画面使用 AI 合成插图，仅演示软件功能，不代表真实病例，不供医学参考。应用内练习使用无病例信息的图形样片。

</details>

**分享前请检查**　应用不会自动脱敏。仅使用获授权的素材，核对患者信息、录音、文件名、封面及署名。不要把病例、截图或原始项目上传到 GitHub 或发给 AI。反馈问题可用内置样片复现。

[完整手册与快捷键](docs/guide.md) · [安装帮助](docs/install.md) · [发布记录](https://github.com/dongmingzh/surgical-studio/releases) · [提交反馈](https://github.com/dongmingzh/surgical-studio/issues) · [开发与测试](docs/development.md) · [第三方许可](THIRD-PARTY.md)

产品创意与设计　**张洞铭 · Dongming Zhang**

本项目提供应用下载和源码查阅，尚未指定开源许可证。
