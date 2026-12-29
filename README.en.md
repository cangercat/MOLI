# MOLI · 模理

[简体中文](README.md) · English · [Download MOLI.html](https://github.com/cangercat/MOLI/releases/latest/download/MOLI.html) · [Portable ZIP](https://github.com/cangercat/MOLI/releases/latest/download/MOLI.zip) · [Test runs](https://github.com/cangercat/MOLI/actions/workflows/check.yml)

**Mod Organizer & Loadout Inspector** helps Minecraft Java Edition players check dependencies before disabling a mod, find releases for a new Minecraft version, compare modpacks and carry key bindings across instances.

**New in v0.3.0** · Check a Prism instance against an incoming `.mrpack` and back up local settings that the update might replace or remove.

## Install with an AI assistant

The single HTML file needs neither Java nor Node.js. Choose `MOLI.zip` for the CLI.

```text
Download MOLI.html from https://github.com/cangercat/MOLI/releases/latest and verify it against SHA256SUMS.txt from that release, save it separately, test the built-in example in Chrome or Edge and tell me where it is without touching my Minecraft instances.
```

**42-second demo** · [English captions](docs/media/MOLI-en.srt)

What happens to AutoSlabs and Forkcart if you disable Fabric API? See how to save a plan without changing the JARs. The upgrade check at 0:26 replays Modrinth results from December 26, 2026.

https://github.com/user-attachments/assets/0fee8981-386b-4f3a-84ab-73ebe13b52a0

![MOLI lists the mods affected when a dependency is selected](docs/dependencies.png)

## Start with a copy

1. [Download MOLI.html](https://github.com/cangercat/MOLI/releases/latest/download/MOLI.html) and open the saved file in Chrome or Edge. The same file runs on Windows and macOS, including Intel and Apple Silicon Macs. Only the optional upgrade check needs internet access. The browser tool needs neither Java nor Node.js. It reads only the files you select and never runs a mod.
2. The interface is in Simplified Chinese. Choose **试用示例** for a demo or **选择 mods 文件夹** to select the `mods` folder of one instance. Set the loader when a file has multiple declarations.
3. Get the [portable ZIP](https://github.com/cangercat/MOLI/releases/latest/download/MOLI.zip) for the CLI, documentation and audit. [SHA-256 checksums](https://github.com/cangercat/MOLI/releases/latest/download/SHA256SUMS.txt) are available for each release.

| Tab | What to do |
| --- | --- |
| 依赖检查 · Dependencies | Select a mod to see which dependants would lose a requirement, which libraries are still shared and which might be unused. Check optional dependencies, conflicts and version constraints separately. |
| 升级检查 · Upgrade check | Check Modrinth for releases matching your target Minecraft version and loader. Export the results or enable six-hour rechecks. |
| 整合包迁移 · Modpack upgrade | Compare the unmodified old pack, your old instance and the new pack using folders or snapshots. IDs and file hashes identify local additions and replacements. Keep a snapshot when you install a pack. Without an original baseline, MOLI cannot reconstruct your edits reliably. |
| 键位迁移 · Key bindings | Load the old and destination `options.txt` files, deselect changes you want to skip and review conflicts. Download a new copy. Only modern mouse and keyboard entries present on both sides are merged. The other destination settings stay intact. Check legacy numeric key codes, changed IDs and per-mod settings by hand. |

## Back up settings before updating a pack

1. Close the game. In `MOLI.html` choose **整合包迁移 → 保护配置** (Modpack upgrade → Protect settings). Click **选择实例文件夹** and select the outer Prism Launcher instance folder containing `mrpack` and either `.minecraft` or `minecraft`. With only the game folder, MOLI can compare incoming files but cannot verify which old overrides may be removed.
2. Click **选择 .mrpack** and choose the matching Modrinth update. You can also drop each input into its slot. Review **可能覆盖** (possible replacements), **可能移除** (possible removals) and **需要核对** (uncertain). Paths and file contents cannot tell you who changed a file.
3. Select individual files or click **勾选风险项** for the first two groups. Choose **下载备份 ZIP**. Confirm the download before updating. `MOLI-settings.zip` contains the selected local originals at paths relative to your game folder. To restore, extract to a temporary directory and test your choices on a copy of the instance. Old settings may conflict with new releases.

This offline check covers common `options*.txt` files, text settings under `config` and `defaultconfigs`, and `.txt` files in `shaderpacks`. Keep the ZIP private because settings may contain personal information. Back up worlds and the full instance separately.

The limit is 4 MiB per settings file, 4,096 files and 64 MiB per backup. Check download-only entries, missing removal records and files over the comparison budget manually. Only standard ZIP-based `.mrpack` files are supported. See the [verification notes](VERIFICATION.md).

## Check a Minecraft upgrade

Choose **升级检查** (Upgrade check) and select your `mods` folder, or reuse the files from the dependency view. Enter a target release such as `1.21.1`, choose Fabric, Forge or NeoForge, then click **联网检查** (Check online). Start with missing releases and unknown files. For identified projects, **查看版本** opens Modrinth. Choose **导出检查结果** to save the report as JSON.

This optional check sends SHA-512 file fingerprints, target version, loader and release filters to Modrinth. A fingerprint can identify a mod. File contents, names and paths stay local. The other tools work offline. Missing records and network errors are inconclusive. Each result describes a published listing. Test dependencies and startup on a copy of your instance.

The optional six-hour recheck watches the selected inventory while this tab stays open. It updates the page title and, where permitted, sends a browser notification once all listings exist. Leaving the upgrade view stops checks. Sleeping browsers can delay them. Reselect the folder after adding or removing files.

Run `node moli.mjs upgrade "/path/to/instance" 1.21.1 fabric` to get a `moli-upgrade/1` JSON report. No JAR is installed, downloaded or replaced.

## Disable and restore

Close Minecraft and any sync tools. Back up your worlds, configuration and mods first. Try changes in a cloned instance. Removing content mods may remove blocks, items or progress. Restoring a JAR cannot undo changes the game made to a save.

For small packs choose **另存模组副本 ZIP**. Extract the ZIP to an empty folder in another instance. Selected mods end in `.jar.disabled`. The archive contains only the active JARs you supplied, with a 256 MiB combined input limit. Include every active JAR for a complete plan. Existing disabled files, configuration and worlds stay outside the archive. Respect each mod's redistribution terms.

For larger packs, extract the portable ZIP and use Node.js 20 or later. The bundled CLI needs no npm install. Create a plan using **保存停用计划** or the `plan` command. Review its JSON before applying it. Keep the file for restoration.

```sh
node moli.mjs scan "/path/to/instance"
node moli.mjs snapshot "/path/to/instance" original.json
node moli.mjs plan "/path/to/instance" change.json "example-1.0.jar"
node moli.mjs apply "/path/to/instance" change.json --confirm
node moli.mjs restore "/path/to/instance" change.json --confirm
```

Plans bind the active inventory and SHA-256 hashes. Missing or unreadable files, ambiguous loaders, duplicate IDs, broken required dependencies and existing destinations can block writes. Recheck a changed instance. Restore also checks the remaining active files. MOLI uses same-directory hard links before unlinking old names, so choose a local filesystem with hard-link support. A failed batch attempts rollback. After a power loss, inspect the files and plan before making changes. To restore manually, verify the file contents and confirm that the original filename is free before removing `.disabled`.

## Scope and verification

MOLI reads Fabric schema 1 with common nested JARs and modern Forge and NeoForge metadata. Embedded libraries, version resolution and client/server rules have limits. Legacy Forge annotations, Quilt-only metadata, injected code and undeclared dependencies fall outside this release. Files over 256 MiB and damaged or resource-intensive archives may need review.

On a fixed set of 2,500 distinct Modrinth projects declaring required external dependencies, **2,484 projects (99.36%)** matched an independent metadata reader across every supported root declaration. All 16 misses are in the [offline report](https://github.com/cangercat/MOLI/releases/latest/download/MOLI-audit.html) and [CSV](https://github.com/cangercat/MOLI/releases/latest/download/MOLI-audit.csv). This regression set informed development. The figure measures metadata agreement and says nothing about whether a world will load. [Sampling details in Chinese](VERIFICATION.md).

Launcher tests exercise eight simulated layouts covering Prism Launcher, MultiMC, HMCL, PCL, Modrinth App, CurseForge, the official launcher and custom paths. Open the actual game directory from your launcher. Maintainers can call `node moli.mjs scan "<game-directory>"` for JSON or `node moli.mjs report "<game-directory>" "<new-report.html>"` for a local report. Keep `MOLI.html` beside the CLI. No launcher ships with this integration by default. [Integration notes in Chinese](LAUNCHERS.md).

## Build and test

```sh
npm ci
npm run build
npm test
node test/launchers.mjs
npm run test:ui
python3 package.py
```

Use `python package.py` on Windows if needed. Set `CHROME_PATH` to override the Chromium executable. To include two real public fixtures, run `node test/public.mjs` with GitHub CLI installed. Then set `PUBLIC_FIXTURE=1` and `AUDIT=1` and repeat the UI test after packaging. Third-party JARs are excluded from distribution.

[MIT license](LICENSE). Bundled dependency notices are in `dist/THIRD-PARTY.txt`. MOLI is an independent community project and is unaffiliated with Mojang or Microsoft.
