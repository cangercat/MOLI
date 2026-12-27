# MOLI 验收记录

## 0.3.0 整合包配置保护

2026 年 12 月 27 日，在 Windows x64 上从 Modrinth 获取下列 8 个公开 `.mrpack`，逐个核对平台列出的 SHA-512。用 Python `zipfile` 读取旧版覆盖文件，在内存中重建 Prism 的游戏目录与 `mrpack` 清单。按新版通用覆盖项和优先级更高的客户端覆盖项独立对比文件内容，再逐项核对 MOLI 的结果。

| 整合包 | 旧版 → 新版 | 本地设置 | 内容变化 | 移除候选 | 相同 |
| --- | --- | ---: | ---: | ---: | ---: |
| Fabulously Optimized | [13.6.0](https://modrinth.com/modpack/fabulously-optimized/version/glnu8pns) → [15.0.0](https://modrinth.com/modpack/fabulously-optimized/version/TB8JallB) | 47 | 18 | 3 | 26 |
| Simply Optimized | [1.21.11-2.0](https://modrinth.com/modpack/sop/version/5XdrQ0cl) → [1.21.11-3.1.2](https://modrinth.com/modpack/sop/version/UP68ggjK) | 14 | 1 | 2 | 11 |
| Additive | [1.21.1](https://modrinth.com/modpack/additive/version/xi3ZndVy) → [26.3](https://modrinth.com/modpack/additive/version/7XE5GM3k) | 17 | 2 | 0 | 15 |
| Adrenaline | [1.21.1](https://modrinth.com/modpack/adrenaline/version/Qh5xnWtF) → [26.3](https://modrinth.com/modpack/adrenaline/version/MShbCeyo) | 7 | 1 | 0 | 6 |
| 合计 | | 85 | 22 | 5 | 58 |

85 项分类均与独立比较结果一致，导出的 27 项风险文件与原件逐字节相同。样本是实际发布的整合包，实例目录和清单由测试模拟。未操作真实启动器、下载关联模组、运行 Minecraft 或验证游戏内恢复效果。这组数据只覆盖上述版本的设置文件。

覆盖顺序和移除判断参考 Prism Launcher 的[更新代码](https://github.com/PrismLauncher/PrismLauncher/blob/40dc36e340238f6966c5f343d2ecd05712079fbc/launcher/modplatform/modrinth/ModrinthInstanceCreationTask.cpp#L90-L144)及[清单格式](https://github.com/PrismLauncher/PrismLauncher/blob/40dc36e340238f6966c5f343d2ecd05712079fbc/launcher/modplatform/helpers/OverrideUtils.cpp)。缺少有效的旧版 `mrpack/modrinth.index.json` 时不推断移除。只将 `overrides.txt` 或 `client-overrides.txt` 中有记录且新版未提供的支持项标为移除候选。安装时才下载的设置文件单独提示核对。

`npm test` 覆盖路径过滤、目录拖放、异常归档、选择范围、内容变化和按需读取。`npm run test:ui` 用离线浏览器验证缺失索引、勾选备份、重新选择、错误后清除旧结果和窄屏布局。配置保护只读取 ZIP 目录、索引和匹配项，目录上限 8 MiB、40,000 条，匹配项的压缩和解压字节合计上限 64 MiB。超过预算的项需人工核对。

## 0.2.0 升级检查

2026 年 12 月 26 日，在 Windows x64 上运行 `node test/upgrade-corpus.mjs 1.21.1`。使用下方 2,500 个已记录项目的公开 SHA-512，按每个样本的首个受支持加载器分组。Modrinth 的批量文件查询返回 2,499 个与原记录一致的项目，1 个 NeoForge 样本 `damage-engine` 没有返回文件记录，按无法确认处理。

| 加载器 | 样本 | 当前文件标注支持 | 有其他正式版 | 暂未查到 | 无法确认 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fabric | 1,555 | 248 | 864 | 443 | 0 |
| Forge | 255 | 4 | 12 | 239 | 0 |
| NeoForge | 690 | 308 | 285 | 96 | 1 |
| 合计 | 2,500 | 560 | 1,161 | 778 | 1 |

针对 1,721 个正向结果，通过另一个 Modrinth 接口逐个核对返回的版本 ID、项目、目标游戏版本、加载器和正式版标记，全部吻合。两个接口同属 Modrinth。778 个未查到的结果未经逐一反向核实，不能把它们视作不兼容。版本可用性会随发布和下架变化。

通过真实浏览器读取公开的 Fabric API 和 YetAnotherConfigLib 文件，分别核对 Fabric 和 NeoForge 的结果。另以模拟响应检查了断网、取消、清除旧结果和导出行为。浏览器测试手动触发六小时定时器，确认版本未齐会继续复查，版本齐全只提醒一次并停止，取消勾选或切换页面也会停止。未等待真实六小时，未验证操作系统通知投递，也没有启动 Minecraft。

## 0.1.0 依赖检查基准

2026 年 12 月 25 日，本机 Windows x64，Node.js 22 和 Python 3.11。

## 声明识别

- 目标为 2,500 个独立真实项目，至少 2,475 个通过。
- 严格结果为 2,484 / 2,500（99.36%）。同一个 JAR 内出现多份支持的格式时，所有根声明都必须匹配。共 269 个多格式项目。2,948 份声明中 2,932 份通过。
- 只看首份受支持声明时为 2,489 / 2,500（99.56%）。以严格结果作为验收依据。

通过 [Modrinth API](https://docs.modrinth.com/api/) 按下载量排序，取搜索结果中最新版本的主 JAR。限定为含 Fabric、Forge 或 NeoForge 标签，平台记录至少一项必需依赖，主文件不超过 8 MiB。按项目 ID 和 SHA-512 去重。每份文件经校验，只提取元数据。没有执行第三方模组。

独立 Python 标准库使用 zipfile、json、tomllib 读出参考结果。首份根声明按 Fabric、NeoForge、Forge 顺序确定，需声明至少一项非平台的客户端适用必需依赖。进入样本后另对所有支持的根声明逐一检查。JS 产品解析器和参考解析器必须在加载器、模组 ID 集合、必需依赖 ID 和版本范围字符串上完全一致。读不到任何一项就记为未通过。自动模式不擅自决定多格式文件对应的实际运行环境。

按候选次序另有 269 个排除项，分为 218 个无外部必需依赖、29 个不支持的格式、20 个无法建立参考、2 个仅服务端。20 个参考解析错误单独记录。采样预筛和这些排除会限制结果的外推范围。

| 未通过类别 | 个数 | 样本占比 |
| --- | ---: | ---: |
| 解析语法问题 | 5 | 0.20% |
| 模组 ID 规则差异 | 4 | 0.16% |
| 附加格式参考解析或字段问题 | 5 | 0.20% |
| 重复元数据或超过限制 | 1 | 0.04% |
| 缺少内嵌文件 | 1 | 0.04% |

这些是本批样本的实际占比。开发期间参考过首批失败项，属于固定样本回归，不是独立盲测。没有测试所有依赖版本求解、隐藏的代码依赖、游戏内启动、实例存档、跨平台实际设备。未知情况的总体触发概率无法由此计算。

## 功能测试

- 11 项核心测试通过。包括直接和间接依赖、循环、可选前置、别名、重复 ID、内嵌提供方、混合加载器、三份清单比较、键位和恢复。
- 8 种模拟布局均用便携命令行完成了清单、停用和恢复。没有修改玩家实例。
- Windows Chrome 离线检查覆盖桌面和移动宽度、实际导出的文件、选中前置后的拦截和组件联动。Fabric API 0.92.2 + YetAnotherConfigLib 3.6.2 的 1.20.1 样本验证了内嵌依赖的连带影响。
- 复核入口为 `MOLI-audit.html` 和 `MOLI-audit.csv`。逐项记录见 `matrix.jsonl`、`cases.jsonl` 和 `excluded.jsonl`。每个版本都带 SHA-512，可定位对应的公开文件。第三方 JAR 不随包分发。

## 在已有缓存上复跑

```sh
node test/verify.mjs
python test/matrix.py
node test/matrix.mjs
python test/report.py
```

生成新样本时需 Python 3.11+ 和 requests，在独立目录运行 `python test/sample.py`。这会联网下载数千份文件，需要足够流量和磁盘空间。实时排名和版本会变化。请保留不同批次的清单。`test/report.py` 的解读与统计校验仅适用于本次冻结的样本。
