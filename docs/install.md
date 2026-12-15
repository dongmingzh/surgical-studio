# 安装 Surgical Studio 2.0.1

[**下载 Mac 安装包（约 137 MB）**](https://github.com/dongmingzh/surgical-studio/releases/download/v2.0.1/Surgical-Studio-Mac.dmg)　·　[图文使用说明](https://github.com/dongmingzh/surgical-studio#readme)

## 只下载一个文件就够了

请点上面的「下载 Mac 安装包」。如果已经打开 GitHub 的下载列表，只选 **Surgical-Studio-Mac.dmg**。源码、校验清单和 Media-Source 都不用安装。

1. 点屏幕左上角的苹果菜单  → **关于本机**。安装包适用于搭载 Apple 芯片、运行 macOS 13 或更高版本的 Mac。M 系列及 MacBook Neo 的 A18 Pro 均符合安装条件。暂不支持 Intel Mac、iPhone、iPad 和 Windows。
2. 点击上方下载链接。只需要 **Surgical-Studio-Mac.dmg**。如果浏览器问保存到哪里，选「下载」。
3. 在访达的「下载」中双击这个文件。把左边的 Surgical Studio 图标拖到右边的「应用程序」文件夹（Applications）。如果已有旧版，请先保存项目、退出旧版，并确认是否要替换。
4. 等复制结束，从访达的「应用程序」打开 Surgical Studio。可以推出访达侧栏里的同名磁盘。点「第一次使用？用样片练习剪辑」，跟着提示试剪一段。

![安装示意图。将左边的软件拖进右边的应用程序文件夹。](images/install.png)

[看一分钟操作演示](https://dongmingzh.github.io/surgical-studio/#watch) · [试着点视频目录](https://dongmingzh.github.io/surgical-studio/example/)

剪辑和导出 MP4 所需的工具已内置。无需注册，也无需安装 Python。只有在会议电脑上需要从 PPT 联动播放网页时，才需另行准备 Python 3。

### Mac 提示无法验证开发者怎么办？

这个版本只有本地签名，未使用 Apple Developer ID 签名，未经 Apple 公证。校验值能检查下载是否一致，不能代替安全审核。

- 如果只是询问是否打开从互联网下载的应用，请核对来源再决定。
- 如果 Mac 无法验证开发者，先阅读 [Apple 的安全说明](https://support.apple.com/zh-cn/102445)。**仅当你信任来源、确认文件未被篡改且单位允许时**，可在尝试打开后前往「系统设置 → 隐私与安全性」，核对应用名称，再自行决定是否点「仍要打开」。
- 如果提示文件损坏、含恶意软件，或校验不符，请停止安装。单位电脑限制安装时，请联系管理员。不要关闭系统安全保护。

## 让 AI 陪我安装

把下面整段复制给 WorkBuddy、ChatGPT 或其他助手。不必发送手术录像、项目文件或包含病例的截图。能否代为操作取决于助手对这台 Mac 的访问权限。

```text
请按这份说明帮我安装 Surgical Studio。先检查我的 Mac 是否兼容，下载后核对文件。遇到系统授权请停下来让我确认，不要读取我的视频。如果你不能操作电脑，请一步一步带我安装。
https://raw.githubusercontent.com/dongmingzh/surgical-studio/main/docs/install.md
```

## 给安装助手的核对清单

1. 先说明你能否控制用户的 Mac。没有本机权限时，只讲上面的安装步骤，每次一步。如果助手运行在云端，不要把云端机器当成用户的 Mac。
2. 仅核对 macOS 版本和芯片型号。只支持 Apple Silicon，macOS ≥ 13。优先查看「关于本机」，注意 Rosetta 下的进程架构可能与机器不同。不兼容即停止。
3. 仅从下列项目的 GitHub Release 下载，允许 GitHub 自身的附件跳转。不要从镜像下载，不要让用户下载源代码或安装开发工具。若已有同名文件，不要静默覆盖。
   - 版本为 2.0.1，仓库为 `dongmingzh/surgical-studio`。
   - [Surgical-Studio-Mac.dmg](https://github.com/dongmingzh/surgical-studio/releases/download/v2.0.1/Surgical-Studio-Mac.dmg)
   - SHA-256 为 `11d626edf7e5f986acedf4113d6c0762f0d4eb591400cc4080a2f247d97c4c8d`
   - 在 Mac 对实际下载文件运行 `shasum -a 256 "$HOME/Downloads/Surgical-Studio-Mac.dmg"`（路径按实际位置调整），并与上述值及[发布校验清单](https://github.com/dongmingzh/surgical-studio/releases/download/v2.0.1/SHA256SUMS.txt)核对。未能核实时告知用户并暂停。
4. 双击 DMG，将应用复制到「应用程序」。已有版本时先让用户保存项目、退出并决定是否替换。遇到密码、授权或安全提示交给用户。不要索取密码、移除隔离属性、改签名或更改安全策略。
5. 复制完成后从「应用程序」启动，确认出现欢迎界面即可。不要打开最近项目或导入任何病例。完成后告诉用户安装位置、已验证的项目及仍需本人处理的提示。
