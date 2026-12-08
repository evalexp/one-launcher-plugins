# 系统控制 (system)

OneLauncher 插件：退出程序、重载配置与插件、打开配置文件。

## 用法

```text
sys:            列出全部操作
sys: quit       退出 OneLauncher
sys: reload     重载 config.toml 与所有插件
sys: edit       用系统默认编辑器打开 config.toml
```

- 输入为空时返回全部 3 项。
- 输入非空时按条目 id 忽略大小写做前缀匹配。
- 条目 id 就是命令本身，可用 Tab 补全为 `sys: quit` / `sys: reload` / `sys: edit`。

## 操作说明

| id | 动作 |
| --- | --- |
| `quit` | 调用 `launcher.app.quit()` 彻底退出宿主；旧版 API 回退到 `launcher.exit()` |
| `reload` | 调用 `launcher.app.reload()` 重新读取配置并热更新插件 |
| `edit` | 调用 `launcher.app.edit_config()` 打开配置文件；无该 API 时回退到 `launcher.shell.open(config_path)` |

`reload` 常用于安装、更新插件或修改 `config.toml` 后立即生效。

## 配置

无插件专属配置。

## 注册

```toml
[plugins.system]
enabled = true
prefix = "sys:"
name = "系统控制"
path = "plugins/system"
```

## 验证

```bash
one-launcher.exe -plugin plugins/system -input "sys: "
one-launcher.exe -plugin plugins/system -input "sys: q"
```
