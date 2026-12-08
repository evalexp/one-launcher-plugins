# SSH 服务器 (ssh-server)

OneLauncher 插件：从 `~/.ssh/known_hosts` 读取连接过的 SSH 服务器，输入 `ssh:` 前缀快速补全，并在 Windows Terminal 中打开 SSH 会话。

## 用法

```text
ssh:                       列出 known_hosts 中所有服务器（最近连接的在前）
ssh: git                   按主机名前缀过滤
ssh: alice@                指定用户名，列出所有服务器
ssh: alice@git             指定用户名 + 主机前缀
ssh: github.com -p 2222    追加 SSH 参数
ssh: github.com -o "ProxyCommand=ssh -W %h:%p jump"
```

- **Tab 补全**：把当前条目补全为 `ssh: <id>`。`id` 就是连接地址本身：未指定用户名时为 `host`，输入带 `user@` 时为 `user@host`，因此补全后用户名不会丢失。
- **Enter**：在 Windows Terminal 新窗口中执行 `ssh`；未安装 Windows Terminal 或启动失败时回退到 `cmd /c start`（系统默认终端）。
- **端口**：known_hosts 中的 `[host]:port` 记录会在用户未显式指定端口时自动追加 `-p <port>`。
- **用户名优先级**：输入中的 `user@` > 参数中的 `-l` > `default_user` 配置。
- **参数位置**：`default_args` 与输入追加的参数都会放在目标地址之前，符合 `ssh [options] destination` 的常规形式；参数值支持单/双引号包裹空格。

## 配置

```toml
[plugins.ssh-server]
enabled = true
# path 默认为 "plugins/ssh-server"，放在默认插件目录时可省略

[plugins.ssh-server.config]
# 未在输入中指定 user@ 时使用的默认用户名
default_user = "root"
# 追加到每条 ssh 命令的默认参数（空白分隔，支持引号）
default_args = "-o ServerAliveInterval=30"
# 自定义 known_hosts 路径；留空则使用 ~/.ssh/known_hosts
# known_hosts_path = "C:/Users/me/.ssh/known_hosts"
# 终端: auto = 优先 Windows Terminal，未找到时回退系统默认终端
#       wt   = 强制 Windows Terminal
#       cmd  = 使用 cmd /c start（系统默认终端）
terminal = "auto"
```

## 数据来源与刷新

- 在 `on_setup` 阶段一次性读取并解析 known_hosts，去重后构建持久服务器常量；`on_query` 阶段不读盘。
- 按 known_hosts 中最后出现的位置倒序排列，最近连接的服务器在前。
- 同名主机去重，保留最后一条记录及其端口。
- 以下记录会被跳过：
  - 哈希主机名 `|1|...`（不可逆，无法还原地址）；
  - 通配符 / 否定模式（`*.example.com`、`!host`）；
  - `@cert-authority`、`@revoked` 标记行。
- known_hosts 变化后，需要重载插件（`sys: reload`）或重启 OneLauncher 才会刷新列表。

## 验证

```bash
# 列出全部服务器
one-launcher.exe -plugin D:\path\to\ssh-server -input "ssh: "

# 过滤 / 用户名 / 追加参数
one-launcher.exe -plugin D:\path\to\ssh-server -input "ssh: git"
one-launcher.exe -plugin D:\path\to\ssh-server -input "ssh: root@"
one-launcher.exe -plugin D:\path\to\ssh-server -input "ssh: github.com -p 2222"

# 触发连接（会在 Windows Terminal 中打开）
one-launcher.exe -plugin D:\path\to\ssh-server -input "ssh: 192.168.1.10" -select 0
```
