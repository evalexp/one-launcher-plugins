# OneLauncher Plugins

OneLauncher 启动器的插件集合。每个插件使用独立目录，以 ES Module（`index.js`）形式加载，并通过 `metadata.prefix` 声明触发前缀。

各插件的功能、配置与用法见对应目录下的 `README.md`。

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

### 方式一：通过 PM 在线安装（推荐）

OneLauncher 的插件管理器（`pm:`）会下载 `index.js` 与插件 `metadata` 声明的资源（如 `Everything64.dll`），写入 `plugins/<plugin-id>/`，自动注册到 `config.toml` 并热重载。

使用前请确认 OneLauncher 已启用 `plugin-manager`。

```text
pm: install github.com/evalexp/one-launcher-plugins/<plugin-id>/index.js
```

例如：

```text
pm: install github.com/evalexp/one-launcher-plugins/ssh-server/index.js
pm: install github.com/evalexp/one-launcher-plugins/everything/index.js
```

也支持 Raw 直链：

```text
pm: install https://raw.githubusercontent.com/evalexp/one-launcher-plugins/main/ssh-server/index.js
```

> PM 源码位于 OneLauncher 仓库的 `plugins/plugin-manager`。

### 方式二：直接下载安装

1. 获取插件目录，任选其一：
   - 克隆仓库后复制对应插件目录：
     ```bash
     git clone https://github.com/evalexp/one-launcher-plugins
     ```
     将 `one-launcher-plugins/<plugin-id>/` 整个目录复制到 OneLauncher 的插件目录：
     - 便携版：`<OneLauncher 目录>/plugins/<plugin-id>/`
     - 安装版：`%APPDATA%\OneLauncher\plugins\<plugin-id>\`
   - 或直接下载该插件的 `index.js`，以及 `metadata` 声明的资源（如 `Everything64.dll`），放入 `plugins/<plugin-id>/`。
2. 在 `config.toml` 中启用：

   ```toml
   [plugins.<plugin-id>]
   enabled = true
   ```

   `prefix`、`name` 可省略（自动读取 `metadata`），`path` 默认为 `plugins/<plugin-id>`。
3. 执行 `sys: reload` 或重启 OneLauncher。

> 直接下载时请确认资源文件齐全：`everything` 需要同目录下的 `Everything64.dll`。

## 卸载

### 通过 PM 卸载

```text
pm: uninstall <plugin-id>
```

在结果中选择对应插件并回车。PM 会删除 `config.toml` 中的 `[plugins.<plugin-id>]` 及其子配置，移除 `plugins/<plugin-id>/` 目录并热重载。

也可以只输入 `pm: uninstall`，浏览所有已安装插件后再选择。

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
