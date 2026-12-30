# OneLauncher Plugins

OneLauncher 启动器的插件集合。每个插件使用独立目录，以 ES Module（`index.js`）形式加载，并通过 `metadata.prefix` 声明触发前缀。

各插件的功能、配置与用法见对应目录下的 `README.md`。

> **OneLauncher v0.4.0 起**：内置的 `pm:` 插件管理器已移除，插件的安装、启用/禁用与卸载改由托盘右键「设置 → 插件」页面完成。安装与卸载前请先将 OneLauncher 升级到 v0.4.0 或更高版本。

## 插件列表

| 插件 | 前缀 | 简介 |
| --- | --- | --- |
| [calculator](calculator/README.md) | `=` | 数学表达式计算 |
| [clash](clash/README.md) | `clash:` | Mihomo 订阅、面板与系统代理 |
| [debug](debug/README.md) | `dbg:` | 宿主内存、句柄、线程与运行时诊断 |
| [everything](everything/README.md) | `fs:` | Everything 全盘文件搜索 |
| [gmotp](gmotp/README.md) | `gmotp:` | 国密 GUOMI-TOTP 动态口令 |
| [ssh-server](ssh-server/README.md) | `ssh:` | 基于 known_hosts 的 SSH 快速连接 |
| [system](system/README.md) | `sys:` | 退出、重载配置、编辑配置 |
| [totp](totp/README.md) | `otp:` | RFC 6238 TOTP 动态验证码 |

## 安装

### 方式一：通过设置窗口安装（推荐）

托盘右键 →「设置」→「插件」页。安装时宿主会自动下载/复制 `index.js` 与插件 `metadata` 声明的资源（如 `Everything64.dll`）到 `plugins/<plugin-id>/`，写入 `config.toml` 并触发重载。

#### 从云端安装

在「从云端安装」区域输入插件 `index.js` 地址并点击「安装」：

```text
github.com/evalexp/one-launcher-plugins/<plugin-id>/index.js
```

例如：

```text
github.com/evalexp/one-launcher-plugins/ssh-server/index.js
github.com/evalexp/one-launcher-plugins/everything/index.js
```

也支持 Gitee、GitLab 地址或 Raw 直链：

```text
https://raw.githubusercontent.com/evalexp/one-launcher-plugins/main/ssh-server/index.js
```

安装期间页面会显示进度条；成功后插件出现在插件列表中并已启用。

#### 从本地文件安装

1. 克隆或下载本仓库，获取插件目录（包含 `index.js` 及其依赖资源）：
   ```bash
   git clone https://github.com/evalexp/one-launcher-plugins
   ```
2. 在「从本地文件安装」区域点击「选择本地文件并安装」，选择该插件目录下的 `index.js`。
3. 宿主会以 `index.js` 所在目录名作为插件 ID，将脚本与同目录依赖资源复制到 `plugins/<plugin-id>/`，写入 `config.toml` 并自动加载。

> 例如选择 `one-launcher-plugins/everything/index.js` 会安装为 `plugins/everything/`，并一并复制同目录的 `Everything64.dll`。

### 方式二：手动安装

1. 将插件目录复制到 OneLauncher 的插件目录：
   - 便携版：`<OneLauncher 目录>/plugins/<plugin-id>/`
   - 安装版：`%APPDATA%\OneLauncher\plugins\<plugin-id>\`
2. 打开设置窗口的「插件」页，本地未配置插件会自动列出，点击「添加配置并启用」；或手动在 `config.toml` 中启用：

   ```toml
   [plugins.<plugin-id>]
   enabled = true
   ```

   `prefix`、`name` 可省略（自动读取 `metadata`），`path` 默认为 `plugins/<plugin-id>`。
3. 若手动修改了配置，执行 `sys: reload` 或重启 OneLauncher。

> 手动复制时请确认资源文件齐全：`everything` 需要同目录下的 `Everything64.dll`。

## 卸载

### 通过设置窗口卸载

1. 托盘右键 →「设置」→「插件」页。
2. 在目标插件分块中点击「卸载插件」并确认。

宿主会通知插件 Worker 释放该插件占用的 DLL 句柄，随后删除 `config.toml` 中的 `[plugins.<plugin-id>]` 及其子配置与 `plugins/<plugin-id>/` 目录，并触发热重载。

### 手动卸载

1. 从 `config.toml` 中删除：

   ```toml
   [plugins.<plugin-id>]
   ```

   以及可能存在的 `[plugins.<plugin-id>.config]`。
2. 删除插件目录：
   - 便携版：`<OneLauncher 目录>/plugins/<plugin-id>/`
   - 安装版：`%APPDATA%\OneLauncher\plugins\<plugin-id>\`
3. 执行 `sys: reload` 或重启 OneLauncher。

> 卸载前请备份 `[plugins.<plugin-id>.config]` 中的自定义配置。

## 安全提示

涉及系统代理、内存转储或 OTP Secret 的插件，请先阅读对应 README 中的安全说明。
