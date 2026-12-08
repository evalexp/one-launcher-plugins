# 调试工具 (debug)

OneLauncher 插件：查看宿主进程的内存、句柄、线程与 QuickJS 运行时指标，导出 minidump 和 JSONL 统计快照。

## 用法

```text
dbg:                     列出全部命令
dbg: mem                 内存概览
dbg: handles             句柄占用
dbg: threads             线程统计
dbg: runtime             QuickJS 运行时
dbg: snapshot            完整快照
dbg: dump                导出 minidump
dbg: export              追加统计快照到 stats.jsonl
dbg: output              查看当前输出目录
dbg: output <path>       设置输出目录
```

别名：`memory`、`handle`、`thread`、`js`、`all`、`minidump`。未识别的输入会按 id 前缀或标题包含匹配操作列表。

## 输出目录

- 配置项 `output` 为空时，dump 与 `stats.jsonl` 写入插件目录。
- 相对路径基于插件目录，绝对路径原样使用。
- 运行时可用 `dbg: output D:/tmp/one-launcher-debug` 设置；该设置只在当前会话生效。
- `dbg: output <path>` 是参数化命令，Tab 只会补全到 `dbg: output`，路径需要手动输入。

## 指标说明

| 命令 | 内容 |
| --- | --- |
| `mem` | 私有字节、工作集、峰值工作集、页面文件、页错误 |
| `handles` | 内核句柄、GDI 对象、USER 对象 |
| `threads` | 线程总数与线程 ID 列表 |
| `runtime` | QuickJS 堆大小、对象/属性/字符串/函数/数组数量、malloc 次数 |
| `snapshot` | 上述四项一次性采集 |
| `dump` | 导出 minidump（完整内存 + 句柄表） |
| `export` | 把当前快照追加到 `<output>/stats.jsonl` |

- 查询指标后按回车，会把完整 JSON 复制到剪贴板。
- `dump` 文件通常远大于进程私有内存，且包含进程内存中的敏感数据；只应在本地分析，用完及时删除。
- `export` 每次回车追加一行，便于观察长期趋势。

## 配置

```toml
[plugins.debug.config]
output = ""
```

| 字段 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `output` | string | `""` | dump 与 stats.jsonl 的输出目录；空串表示插件目录 |

## 注册

```toml
[plugins.debug]
enabled = true
prefix = "dbg:"
name = "调试工具"
path = "plugins/debug"
```

## 验证

```bash
one-launcher.exe -plugin plugins/debug -input "dbg: mem"
one-launcher.exe -plugin plugins/debug -input "dbg: output D:/tmp/ol-debug" -select 0
one-launcher.exe -plugin plugins/debug -input "dbg: dump" -select 0
```
