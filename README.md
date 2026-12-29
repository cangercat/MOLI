# 模理 MOLI

简体中文 · [English](README.en.md) · [下载单文件网页](https://github.com/cangercat/MOLI/releases/latest/download/MOLI.html) · [下载便携包](https://github.com/cangercat/MOLI/releases/latest/download/MOLI.zip) · [测试状态](https://github.com/cangercat/MOLI/actions/workflows/check.yml)

**Mod Organizer & Loadout Inspector**　·　Minecraft Java 版模组整理、迁移与升级检查

“模”指模组，“理”指整理清单、理清依赖。MOLI 读作茉莉。

**v0.3.0 新增配置保护**　更新整合包前，选好 Prism 实例和新版 `.mrpack`，检查哪些本地设置可能被覆盖或移除，再按需备份。

## 让 AI 帮你安装

单文件版不需要安装 Java 或 Node.js。需要命令行时改选 `MOLI.zip`。

```text
请从 https://github.com/cangercat/MOLI/releases/latest 下载 MOLI.html，用同版 SHA256SUMS.txt 校验后单独保存，在 Chrome 或 Edge 中打开并验证内置示例，告诉我文件位置，别动我的 Minecraft 实例。
```

**42 秒演示** · [中文字幕](docs/media/MOLI-zh.srt)

停用 Fabric API，哪些模组会受影响？用三个真实模组看看如何预览并保存停用计划。0:26 起演示升级检查，画面回放的是 2026 年 12 月 26 日的 Modrinth 查询结果。

https://github.com/user-attachments/assets/32155db6-16e6-4a37-954f-aef724a24551

![选择一个前置模组后查看哪些模组会受影响](docs/dependencies.png)

## 直接使用

在 Windows 或 macOS 上[下载 MOLI.html](https://github.com/cangercat/MOLI/releases/latest/download/MOLI.html)，用 Chrome 或 Edge 打开后点「试用示例」。Intel、AMD 和 Apple Silicon 用同一份文件。网页无需安装 Java 或 Node.js，只在本机读取你选择的文件，不执行模组。除可选的升级检查外，所有功能均可离线使用。建议选择单个实例的 `mods` 文件夹，避免把启动器自己的库算进来。

需要命令行、启动器接入或验收记录时，下载[完整便携包](https://github.com/cangercat/MOLI/releases/latest/download/MOLI.zip)并解压。[SHA-256 校验值](https://github.com/cangercat/MOLI/releases/latest/download/SHA256SUMS.txt)随每版发布。

- **依赖检查**　选择想停用的模组。右侧列出失去前置的模组、仍被共用和可能闲置的前置。如果一个文件有多套加载器声明，使用上方菜单选择当前实例的加载器。可选前置、软冲突和版本条件需要自行核对。
- **升级检查**　按目标 Minecraft 版本和加载器查询 Modrinth，看看哪些模组已有正式版，哪些还要等。可导出结果，也可开启每 6 小时复查。
- **整合包迁移**　用升级前未修改的旧整合包、自己的旧实例、新整合包做三份对照。三栏都能使用文件夹或 MOLI 快照。首次安装后可先导出一份原始清单。按 ID 和文件哈希区分新增与替换，只提供迁移建议。若只剩自己改过的实例，无法准确还原哪些是后来装的。
- **键位迁移**　分别选旧实例和目标实例的 `options.txt`。取消不想覆盖的修改，解决潜在冲突后下载新副本。仅合并双方已有的现代键鼠条目，保留目标文件中的其他配置。旧数字键码、另存配置的模组及新旧不同 ID 需单独确认。

## 更新整合包前，怎样保留我的设置？

1. 关闭游戏。打开 `MOLI.html`，进入 **整合包迁移 → 保护配置**。点「选择实例文件夹」，选 Prism Launcher 实例的外层目录，应包含 `mrpack` 和 `.minecraft` 或 `minecraft`。只选游戏目录仍可比较新版内容，但无法核实旧包移除记录。
2. 点「选择 .mrpack」，导入相应的新版 Modrinth 整合包。也可以分别拖入两个位置。查看「可能覆盖」「可能移除」和「需要核对」的条目。工具只比较路径和文件内容，无法断定是谁做了修改。
3. 逐条勾选，或点「勾选风险项」选中前两组。点「下载备份 ZIP」，确认 `MOLI-settings.zip` 成功保存后再更新。备份仅包含所选本地文件，保留游戏目录下的相对路径。若要恢复，请解压到临时目录，核对后在实例副本上试用。旧配置可能与新版不兼容。

本功能完全离线，适用于常见的 `options*.txt` 设置、`config` 与 `defaultconfigs` 下的常见文本配置和 `shaderpacks` 下的 `.txt` 文件。某些模组会在配置中保存个人信息，请将备份留在本机。请另行备份世界和完整实例。

每个设置文件最多 4 MiB，一次最多 4,096 项、备份最多 64 MiB。新版中仅提供下载地址的配置、缺少旧清单的移除项，以及超出读取预算的条目，都需自行核对。只支持普通 ZIP 格式的 `.mrpack`。详见[验证范围](VERIFICATION.md)。

## 停用与恢复

先关闭游戏和同步工具，备份世界、配置和模组。建议在克隆的实例上试一次。移除内容模组可能导致方块、物品或进度丢失。重新启用 JAR 无法恢复已被游戏改写的世界。

**小型整合包**　点击「另存模组副本 ZIP」。在另一个实例的空目录解压。选中的 JAR 以 `.jar.disabled` 结尾。ZIP 仅含本次选择的启用 JAR，不含原有停用文件、配置、存档或启动器。选中部分 JAR 时，结果也仅涵盖这些文件。总输入上限 256 MiB。请遵守模组的分发许可，仅作个人本机测试。

**大型整合包或启动器**　安装 Node.js 20 或更高版本。使用便携包内的 `moli.mjs`，无需安装 npm 包。在浏览器保存停用计划后查看 JSON 并确认，或用下列 `plan` 命令生成。每个文件名必须完整。

```sh
node moli.mjs scan "/path/to/instance"
node moli.mjs snapshot "/path/to/instance" original.json
node moli.mjs plan "/path/to/instance" change.json "example-1.0.jar"
node moli.mjs apply "/path/to/instance" change.json --confirm
node moli.mjs restore "/path/to/instance" change.json --confirm
```

- 计划绑定启用清单和每个文件的 SHA-256。缺失、未知、未确认的多格式、重复 ID、受影响的必需依赖或目标文件已存在时会阻止写入。清单变化后请重新检查。恢复也要求其余活动文件与计划一致。
- `apply` 仅在指定实例的 `mods` 目录内操作。使用同目录硬链接和移除旧文件名来避免覆盖现有文件。请使用支持硬链接的本地文件系统。批量操作出错会尝试恢复之前的名称，异常断电不保证整批回滚。中断后先核对目录和计划，不要直接删除文件。
- `restore` 使用原计划恢复名称。保留该计划。手工恢复时，先核对文件内容和原名目标不存在，再把对应文件的 `.disabled` 后缀去掉。
- 未实现加载器全过程。仅识别清单声明，支持 Fabric schema 1 及其常用内嵌 JAR、现代 Forge 和 NeoForge 元数据。内嵌库、版本范围和客户端与服务端规则的处理不完整。Forge 旧注解、Quilt 专用格式、运行时注入及未声明依赖不在本版保证内。单 JAR 超过 256 MiB、严重损坏或解析超限时会提示核对。

## 什么时候可以升级 Minecraft？

点「升级检查」，选择当前实例的 `mods` 文件夹。刚做完依赖检查时可直接沿用已选文件。输入目标正式版本号，例如 `1.21.1`，选 Fabric、Forge 或 NeoForge，再点「联网检查」。先看暂未查到正式版和无法确认的条目。已识别的项目可点「查看版本」打开 Modrinth 页面。点「导出检查结果」可保存 JSON 报告。

只有升级检查需要联网。为匹配文件，MOLI 将 SHA-512 指纹、目标游戏版本、加载器和筛选参数发给 Modrinth。指纹能识别模组，不发送文件内容、文件名或路径。原有依赖、迁移和键位功能仍可离线使用。

- 正式版已齐表示各个文件分别有对应的平台声明。请复制实例再试，目标版本可能引入新依赖。
- 未收录、网络错误和平台响应不一致均列为无法确认。未查到正式版的项目可能仅在其他平台发布。
- 可勾选每 6 小时复查。页面保持打开时根据本次选择的清单复查，齐全时更新页签标题并在获准时通知。浏览器休眠可能延迟，离开此页或关闭网页即停止。目录增删文件时请重新选择。

命令行使用 `node moli.mjs upgrade "/path/to/instance" 1.21.1 fabric`，标准输出为 `moli-upgrade/1` JSON。只读查询，不下载或替换 JAR。详见[启动器接入指南](LAUNCHERS.md)。

## 验收与集成

在 2,500 个声明了外部必需依赖的真实 Modrinth 项目中，2,484 个项目的全部受支持根声明与独立解析结果一致，**通过率 99.36%**。16 个未通过样本也保留在[逐项报告](https://github.com/cangercat/MOLI/releases/latest/download/MOLI-audit.html)和 [CSV](https://github.com/cangercat/MOLI/releases/latest/download/MOLI-audit.csv) 中。固定样本用于开发和回归，结果不能推断游戏启动成功率。

Prism、MultiMC、HMCL、PCL、Modrinth App、CurseForge、官方启动器和自定义路径均以模拟目录测试。可从启动器打开实例文件夹后选择 `mods`。目前没有在这些启动器中预装 MOLI。

- [启动器接入指南](LAUNCHERS.md)
- [样本与限制](VERIFICATION.md)

## 从源码构建

```sh
npm ci
npm run build
npm test
node test/launchers.mjs
npm run test:ui
```

使用 Node.js 20 或以上版本。`CHROME_PATH` 可指定本地 Chromium 或 Chrome。测试只操作独立的临时夹。运行 `python3 package.py`（Windows 也可用 `python package.py`）打包离线文件和固定样本报告。使用 GitHub CLI 运行 `node test/public.mjs` 可下载并校验两个公开样本，再设置 `PUBLIC_FIXTURE=1` 和 `AUDIT=1` 运行界面测试。第三方 JAR 不随包分发。

源码采用 [MIT 许可](LICENSE)。内置依赖许可见 `dist/THIRD-PARTY.txt`。本项目由社区独立维护，与 Mojang 和 Microsoft 无隶属关系。
