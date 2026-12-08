# 动态验证码 (totp)

OneLauncher 插件：本地生成 RFC 6238 TOTP 动态验证码，回车复制。

## 用法

```text
otp: <Base32 Secret>
otp: s=<Secret>&a=<SHA1|SHA256|SHA512>&i=<周期秒>
```

示例：

```text
otp: JBSWY3DPEHPK3PXP
otp: s=JBSWY3DPEHPK3PXP&a=sha256&i=60
```

- 直接输入的内容会整体作为 Base32 Secret。
- 键值模式支持 `s` / `secret`、`a` / `algorithm`、`i` / `interval`，用 `&` 分隔，参数名忽略大小写。
- `algorithm` 仅支持 `SHA1`、`SHA256`、`SHA512`；`interval` 必须是正整数。
- Secret 中的空格与 `=` 填充在解码时会自动忽略。

## 交互

- 查询时按当前时间计算 6 位验证码，副标题显示剩余有效秒数、算法与周期。
- **回车**把验证码复制到剪贴板。
- 验证码不会自动刷新；重新编辑查询内容可重新计算。计算结果是动态值，Tab 补全没有意义，请直接回车复制。

## 配置

```toml
[plugins.totp.config]
interval = 30
algorithm = "SHA1"
```

| 字段 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `interval` | number | `30` | 默认周期（秒），可被输入中的 `i=` 覆盖 |
| `algorithm` | string | `SHA1` | 默认算法，可被输入中的 `a=` 覆盖 |

## 错误提示

| 情况 | 提示 |
| --- | --- |
| 输入为空 | 不返回结果 |
| Secret 为空（如 `otp: s=&a=sha1`） | 提示输入 Base32 Secret |
| Base32 含非法字符 | 提示无效 Secret（Base32 字符集为 A-Z 与 2-7） |

## 安全说明

- Secret 只在输入内容与本次查询的 JS 内存中使用，插件不落盘、不联网。
- 启动器输入框、剪贴板与进程内存仍可能保留明文，请自行评估使用场景。

## 注册

```toml
[plugins.totp]
enabled = true
prefix = "otp:"
name = "动态验证码"
path = "plugins/totp"
```

## 验证

```bash
one-launcher.exe -plugin plugins/totp -input "otp: JBSWY3DPEHPK3PXP"
one-launcher.exe -plugin plugins/totp -input "otp: s=JBSWY3DPEHPK3PXP&a=sha256&i=60"
```
