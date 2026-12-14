<p align="center"><picture>
  <source media="(max-width: 920px)" srcset="assets/readme/compact.png">
  <img src="assets/readme/cover.png" width="100%" alt="Surgical Studio · 两小时的手术，怎么讲好十分钟？为外科医生设计的 Mac 视频工作台。">
</picture></p>

<p><picture>
  <source media="(max-width: 1140px)" srcset="assets/readme/rule.svg">
  <img align="right" width="414" src="assets/readme/export-web.jpg" alt="导出演示包中的网页实拍。左边播放视频，右边点击步骤跳转。">
</picture></p>

**上台还在拖进度条找画面？**<br>标好步骤，现场[点名称就能跳转](#jump)。

**只想留三段，还得分开剪再拼？**<br>[选出要讲的几段](#keep)，合成一个 MP4。

**时间有限，关键动作不想加速？**<br>填好目标时长，[只加速其他片段](#time)。

**镜头移走了，学生还没看清？**<br>[定格三秒](#teach)，用引线指出位置。

<p align="center">
  <br clear="right">
  <a href="https://github.com/dongmingzh/surgical-studio/releases/download/v2.0.1/Surgical-Studio-Mac.dmg"><img src="docs/images/download.png" width="190" alt="下载 Surgical Studio 2.0.1 Mac 版"></a><br>
  Apple 芯片 · macOS 13+<br>
  未经 Apple 公证，请先看<a href="docs/install.md">安装说明</a>
</p>

<a id="start"></a>
<details>
<summary><strong>安装与入门 · 先用样片练习</strong></summary>

1. 打开苹果菜单 →「关于本机」，确认搭载 Apple 芯片且系统为 macOS 13 或以上。MacBook Neo 的 A18 Pro 符合安装条件。暂不提供 Intel Mac、Windows 或手机版安装包。
2. [下载 Mac 版](https://github.com/dongmingzh/surgical-studio/releases/download/v2.0.1/Surgical-Studio-Mac.dmg)，只需约 137 MB 的 `Surgical-Studio-Mac.dmg`。双击打开，把左边的应用拖到右边的「应用程序」。复制完成后，从「应用程序」打开。遇到安全提示，请先看[安装与校验说明](docs/install.md)。
3. 点「第一次使用？用样片练习剪辑」。点「开始保留」，等几秒，点「结束保留」，再点「预览这 1 段」。练习不会改动你的项目。

也可以[复制安装说明给 WorkBuddy 或 ChatGPT](https://dongmingzh.github.io/surgical-studio/#assistant)。只发安装说明，请勿发送病例或项目。

</details>

<a id="jump"></a>
## 讲到哪一步，就播哪一步

Surgical Studio 是一款中文 Mac 应用，无需注册。把 MP4 或 MOV 拖进窗口，就能在本机剪辑、标注和演示。

播放到想讲的画面时，按 <kbd>N</kbd> 或点 **记位置**。给这一步起个名字，例如「消化道重建」。

上台后点「演示」，再点左边的「消化道重建」，视频就会跳回那里。**暂停时跳转，画面仍保持暂停。** 你可以先讲解，再按空格播放。

![演示模式实机图。点击左侧步骤可跳转，视频中的引线指向夹取位置。](docs/images/present.jpg)

*实机截图中的训练模型由 AI 合成，仅演示软件操作，不含真实病例。*

<a id="keep"></a>
## 从原片里留下一分钟

按 N 只记位置。要做短片，**两次 K 之间的画面会留下来**，原片始终不变。

1. **01:10**　按 <kbd>K</kbd> 开始保留。
2. **02:10**　再按 <kbd>K</kbd> 结束保留。
3. 点「预览这 1 段」，只看这 **60 秒**。

也可以直接点画面下方的「开始保留」和「结束保留」。跳到下一段开头，再做一次。下面从 20 分钟的录像中选出三段，按原速拼成 5 分钟。

![原片里保留了 01:10 到 02:10、06:20 到 08:20、15:00 到 17:00，分别长 1、2、2 分钟。](docs/images/timeline.png)

第一段在 02:10 结束，第二段从 06:20 开始。**02:10 到 06:20 这段等待时间不会进入短片。**

点「成片」调整顺序，再点「预览这 3 段」连起来看。赶时间就点 **检查衔接**，只看每个接头前后各最多两秒。

[在线试按两次 K，无需上传视频](https://dongmingzh.github.io/surgical-studio/#keep)

<details>
<summary><strong>按错了，或者已经用 N 记过位置，怎么改？</strong></summary>

- 第二次按 K 之前，按 <kbd>Esc</kbd> 放弃本段。刚完成时，按 <kbd>⌘ Z</kbd> 撤销。想留着名字但不放进短片，取消勾选「保留此段」。
- 按 N 只记位置。点已有步骤，拖到结尾，点「用当前画面设为结束」，勾选「保留此段」。不必重新找开头。
- 双击步骤放大时间轴，拖动蓝色手柄微调。方向键左右移 5 秒，按住 Shift 改为 1 秒。逗号和句号按平均帧率逐帧微调。
- 已有时间表？点「成片 → 手动输入一个步骤的起止时间」，填名称和起止时间，确认已勾选「保留此段」。

</details>

<a id="time"></a>
## 关键动作原速，其他片段加速

**14 分钟的片段，怎么在 10 分钟内讲完？** 其中 2 分钟原速讲解，其余 12 分钟加速到 1.5×，只占 8 分钟。合起来正好 10 分钟。

1. 打开「成片」，把关键的 2 分钟单独设为 **1×**，其余片段选「跟随」。
2. 在「会议目标时长」填 **10:00**。只填 `10` 会被理解为 10 秒。
3. 点 **跟随片段采用 1.5×**，建议才会生效。核对「预计成片」，再预览一遍。

[算算你的片段该用几倍速](https://dongmingzh.github.io/surgical-studio/#calc)

<details>
<summary><strong>看实机设置，如何把上面的 5 分钟剪到 4 分钟？</strong></summary>

保留中间 2 分钟原速，另外两段共 3 分钟，按 1.5 倍播放后只占 2 分钟。导出范围选「仅保留的 3 段」。

![在成片面板中设置 04:00 目标，跟随片段采用 1.5×。三段分别为 40 秒、2 分钟和 1 分 20 秒。](docs/images/timing.png)

</details>

<details>
<summary><strong>整片加速、倍速上限与文件大小</strong></summary>

- **整片加速**　20 分钟原片想全部放完，点「导出与分享」，范围选「完整视频」，导出倍速选 2×。不加定格时预计 10 分钟。播放器下方的倍速只影响看片。
- **没有建议**　至少留一段「跟随」。建议范围为 0.5–2×。如果只有 8 分钟，20 分钟全选即使 2× 也放不完，先剪到 16 分钟以内。单独设速和定格都会影响结果，软件不会自动删镜头。
- **限制文件大小**　缩短时长不能保证文件体积按比例变小。目前不支持指定 MB 自动压缩。

</details>

<a id="teach"></a>
## 把关键画面多留三秒

按空格暂停，在「标注」里选工具。按 <kbd>L</kbd> 点出具体位置，按 <kbd>B</kbd> 沿边缘画虚线，或按 <kbd>R</kbd> 给整片区域着色。

<img src="docs/images/anatomy.jpg" width="49%" alt="引线标签标出一个夹取位置"> <img src="docs/images/region.jpg" width="49%" alt="半透明着色突出圆环所在区域">

**让字幕显示 3 秒**，视频会继续播放。**让画面定格 3 秒**，成片会在标注出现时多停 3 秒，期间静音。标注不会自动跟随镜头移动，定格后更方便逐点讲解。

[对照六种标注效果](https://dongmingzh.github.io/surgical-studio/#teach)

<details>
<summary><strong>怎样加标题、字幕、引线和区域颜色？</strong></summary>

- **标题**　点左侧步骤 →「用步骤名称生成标题」。也可以按 <kbd>T</kbd> 输入文字，选「步骤标题」，补充副标题。
- **字幕**　按 <kbd>T</kbd> 输入文字，回车后选「字幕带」或「纯文字」。可选学术宋体或现代黑体。双击改字，拖动换位置。
- **引线**　按 <kbd>L</kbd>，点要指的位置，再输入名称。文字和引线末端可以分别拖动。
- **虚线与着色**　按 <kbd>B</kbd> 或 <kbd>R</kbd>，沿边缘点至少 3 个点，按回车或点「完成绘制」。拖动节点微调，双击边线补点。区域可调颜色和浓度。按住 <kbd>H</kbd> 对照原画面。
- **时间**　在左栏选持续时间、填写出现和消失时间，或拖动红色手柄。用「定格讲解」设置额外停留时间。要看定格效果，请预览成片，并在导出时打开「画面标注」。

</details>

<a id="deliver"></a>
## 交片和上台，各带什么？

**发给会务组，选 MP4。** 点「导出与分享」，确认范围、倍速、画面标注和预计时长，再点「确认生成」。交片建议选「精准」，快速模式可能多出或少掉边缘画面。

> 只交刚才选好的三段，请选 **仅保留的 3 段**。选择「完整视频」会把没勾选的画面也导出。交付前播放实际文件，检查开头、接头和结尾。

**想在会上按步骤播放，选演示包。** 网页把视频和步骤目录放在同一屏。可编辑的 PPT 分成封面和目录，放映时点击步骤名称可打开网页并跳到对应画面。剪辑后，步骤时间自动重算。上面三段按原速拼接，第二段从短片的 01:00 开始，第三段从 03:00 开始。

[查看导出网页实拍](assets/readme/export-web.jpg)

<details>
<summary><strong>看新版 PPT 封面、章节页和会场播放方法</strong></summary>

![新版可编辑 PPT 封面。模拟训练画面与播放入口。](docs/images/cover.jpg)

![新版 PPT 章节页。点击步骤名称可以在演示网页跳转。](docs/images/steps.jpg)

可以选暂停画面做封面，填写会议、术者、医院和科室。把**整个演示文件夹**复制到会场电脑。PPT 联动需要 Python 3，先运行「启动演示.command」（Mac）或「Start Presentation.bat」（Windows），保持启动窗口打开，再在 PPT 放映时点步骤。

建议提前试播。现场限制脚本或链接时可直接播包内的 `video.mp4`，播放 MP4 不需要 Python。

</details>

**按 ⌘ S 保存项目。** 保留原片，下次点「打开项目」选 JSON。已经写入成片的文字要回到原始项目修改。视频搬家后可重新定位，无法播放时从「项目」里选「生成兼容预览」。

**分享前请检查**　软件不会自动脱敏。只用已获授权的录像，核对画面、声音、文件名、封面和署名。原始项目可能含私人备注及路径，请勿发给观众。反馈问题请用内置样片复现。

---

[使用手册](docs/guide.md) · [安装帮助](docs/install.md) · [版本记录](https://github.com/dongmingzh/surgical-studio/releases) · [反馈](https://github.com/dongmingzh/surgical-studio/issues)

<details>
<summary>开发、测试与许可</summary>

[开发与测试](docs/development.md) · [第三方许可](THIRD-PARTY.md)

本项目提供应用下载和源码查阅，尚未指定开源许可证。

</details>

产品创意与设计　**张洞铭 · Dongming Zhang**
