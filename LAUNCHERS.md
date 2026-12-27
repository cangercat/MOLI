# MOLI 如何接入启动器

优先给玩家一个“检查这个实例”的入口。启动器已经知道当前游戏目录，无需 MOLI 扫描用户主目录、访问登录凭证、修改启动命令或注入游戏。网页可以独立使用。只有自动送入目录的方式需要本地命令行。

## 现有入口

| 启动器 | 用户入口与接入建议 |
| --- | --- |
| [Prism Launcher](https://prismlauncher.org/wiki/help-pages/Custom-commands/) | 从实例打开游戏文件夹，拖入 mods。原型可以使用退出后命令，`node "/absolute/path/moli.mjs" prism` 从 `INST_MC_DIR` 读取实际实例，向标准输出写 JSON。先在副本中测试。 |
| [MultiMC](https://github.com/MultiMC/Launcher) | 从实例目录定位实际的 Minecraft 目录，传入其绝对路径。已有自定义命令时使用相同的只读入口，避免覆盖其他用户命令。 |
| [HMCL](https://docs.hmcl.net/launcher/isolation.html) 和 [PCL](https://github.com/Hex-Dragon/PCL2) | 按当前启动器选中的游戏目录取路径。开启版本隔离时不要把共享的 .minecraft 根目录当成当前实例。 |
| [Modrinth App](https://github.com/modrinth/code) 和 [CurseForge](https://support.curseforge.com/) | 先使用已安装的实例文件夹。分发包里的清单不能替代真实本地 JAR。建议把检查入口放在实例管理页。 |
| 官方启动器及其他自定义目录 | 使用对应配置的游戏目录或直接选 mods。只在 Java 版模组实例中使用。 |

## 可选的升级检查

用户发起版本检查时执行 `node moli.mjs upgrade "<game-directory>" 1.21.1 fabric`。目标加载器可选 `fabric`、`forge`、`neoforge`。只向 Modrinth 查询指纹和目标条件。不要在静默启动时发送清单。

标准输出的 `format` 为 `moli-upgrade/1`。`items` 保留每个文件及其 `status`，分别为 `current` 当前正式版已标注支持、`available` 查到目标正式版、`waiting` 暂无目标正式版、`unknown` 无法确认。`errors` 会报告请求异常。`allListed` 仅表示该批文件均有正式版声明，不等于可直接启动。不要根据它自动更新实例。

## 给维护者的最小改动

用户点击实例菜单，调用下面任一入口。`node` 和工具路径从本地可信设置获得，每个参数独立传递。不拼接 shell。给每次交互报告分配一个新的本地文件名。启动器只需打开浏览器预览，不必嵌入新的依赖解析器。

```sh
node moli.mjs scan "<game-directory>"
node moli.mjs report "<game-directory>" "<new-report.html>"
```

将 `moli.mjs` 和 `MOLI.html` 放在同一目录。宿主知道使用的加载器时可设置子进程环境变量 `MOLI_LOADER`，值为 `Fabric`、`Forge` 或 `NeoForge`。自动模式遇到多格式文件会要求确认。报告含模组名称和哈希，只保存在本地。退出码 0 表示检查完成，需另读 `problems` 和 `affected`。报告内不打包 JAR。这些字段是 `moli-scan/1` 里的 JSON 数组。

```js
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const {stdout} = await promisify(execFile)(trustedNode, [trustedMoli, 'scan', gameDir], {
  env: {...process.env, MOLI_LOADER: loader}, windowsHide:true,
  maxBuffer:32*1024*1024, timeout:120000
});
const result = JSON.parse(stdout);
if (result.format !== 'moli-scan/1') throw Error('Unsupported MOLI report');
showInInstance(result.problems, result.warnings, result.mods);
```

不要把 `apply` 放进启动或退出钩子。宿主可只采纳展示功能。出现错误时退回原来的启动流程。

## 上游优先级

1. [Prism #1703](https://github.com/PrismLauncher/PrismLauncher/issues/1703) 关心哪些是玩家自己装的。可先展示额外添加列表和三份清单对照，争取一个可选的外部动作。
2. [Modrinth #3143](https://github.com/modrinth/code/issues/3143) 关心移除时共用的前置。先展示一个前置被多个模组共用、移除其一后仍需保留的实例。
3. HMCL、PCL 先用中文图文演示隔离实例的正确选法。对方接受后再适配原生菜单。

仅验证了 8 种模拟目录布局和环境变量传递。测试包含空格、中文路径、HTML 报告、计划、停用、恢复。未逐个启动真实客户端，未声明与任一启动器存在合作关系。
