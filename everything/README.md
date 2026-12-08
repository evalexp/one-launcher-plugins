# Everything 全盘文件搜索 (everything)

OneLauncher 插件：通过 Everything SDK 调用本地 Everything 索引，按文件名或路径全盘搜索文件与文件夹。

## 前置条件

- `Everything64.dll` 必须与 `index.js` 放在同一插件目录（仓库已附带 x64 版本）。
- Everything 客户端必须已安装并正在运行；SDK 通过 IPC 查询索引。
- 仅支持 Windows x64。

未检测到 Everything 运行时，插件会返回提示条目；选中该条目会尝试通过 `launcher.shell.open("everything.exe")` 启动客户端。

## 用法

```text
fs: <Everything 搜索语法>
```

示例：

```text
fs: report.docx
fs: ext:ps1 path:D:\src
fs: folder: node_modules
```

- 输入为空时不返回结果。
- 搜索语法由 Everything 解析，支持 `ext:`、`path:`、`folder:`、`regex:` 等。
- 结果按 Everything 的排序返回，单次最多 `max_results` 条（硬上限 500）。

## 交互

- **回车**：用系统默认程序打开文件或文件夹。
- **右键**：
  - 文件：打开文件、用默认程序选择器打开、复制完整路径、打开所在目录；
  - 文件夹：在资源管理器中打开、复制完整路径、打开所在目录。

## 配置

```toml
[plugins.everything.config]
max_results = 50
```

| 字段 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `max_results` | number | `50` | 单次查询返回上限，超过 500 时按 500 截断 |

> UI 默认只展示 `general.max_results` 条，更多结果可在列表中滚动查看。

## 说明

- 插件加载时由宿主绑定 `Everything64.dll`；DLL 缺失或架构不匹配会导致插件无法加载。
- 搜索路径缓冲区固定为 512 个 UTF-16 单元，超长路径可能被截断。
- 结果条目的 id 就是完整路径，便于宿主去重与后续处理。

## 注册

```toml
[plugins.everything]
enabled = true
prefix = "fs:"
name = "Everything 全盘文件搜索"
path = "plugins/everything"
```

## 验证

```bash
one-launcher.exe -plugin plugins/everything -input "fs: notepad.exe"
```
