# Clash 控制器 (clash)

OneLauncher 插件：通过 Mihomo / Clash Meta 的 external-controller 更新订阅、打开面板、切换 Windows 系统代理。

## 前置条件

| 环境变量 | 必填 | 说明 |
| --- | --- | --- |
| `MIHOMO_CONFIG` | 是 | Mihomo 配置文件（YAML）的绝对路径，插件从中读取 `external-controller`、`secret`、`mixed-port` |
| `SUBSCRIPTION_URL` | 更新订阅时必填 | 订阅地址，下载内容会直接覆盖 `MIHOMO_CONFIG` |

Mihomo / Clash Meta 需要已启动并开启 external-controller，插件默认访问 `127.0.0.1:<port>`。

## 用法

```text
clash:                   列出全部操作
clash: update            更新订阅
clash: dash              打开 MetaCubeXD 面板
clash: enable            开启系统代理
clash: disable           关闭系统代理
clash: subscription      查看订阅文件更新时间
```

输入按条目 id 忽略大小写前缀匹配；条目 id 即命令，可用 Tab 补全到 `clash: <id>`。

## 操作说明

| id | 说明 |
| --- | --- |
| `update-subscription` | 备份当前配置为 `<MIHOMO_CONFIG>.bak` → GET `SUBSCRIPTION_URL`（20 秒超时）→ 覆盖写入配置文件 → PUT `http://127.0.0.1:<port>/configs?force=true` 通知 Mihomo 重载 |
| `dash` | 在默认浏览器打开 `http://127.0.0.1:<port>/ui/metacubexd/#/setup?...`（需要 Mihomo 已提供 MetaCubeXD 面板资源） |
| `enable-system-proxy` | 从配置读取 `mixed-port`，写入 HKCU 系统代理 `127.0.0.1:<mixed-port>`，并设置 `ProxyOverride=<local>` |
| `disable-system-proxy` | 将 `ProxyEnable` 设为 0 |
| `subscription-time` | 根据配置文件修改时间显示并复制“多久前更新” |

- 开启/关闭系统代理通过 `batch_exec` 写入注册表，失败时会自动请求一次 UAC 提权；用户取消会给出提示。
- 订阅更新与系统代理操作都会用 MessageBox 反馈成功或失败。

## 配置

无插件专属配置。端口、密钥与代理端口均从 `MIHOMO_CONFIG` 指向的文件解析：

```yaml
external-controller: 127.0.0.1:9090
secret: your-secret
mixed-port: 7890
```

## 注册

```toml
[plugins.clash]
enabled = true
prefix = "clash:"
name = "Clash 控制器"
path = "plugins/clash"
```

## 验证

```bash
one-launcher.exe -plugin plugins/clash -input "clash: "
one-launcher.exe -plugin plugins/clash -input "clash: subscription-time" -select subscription-time
```
