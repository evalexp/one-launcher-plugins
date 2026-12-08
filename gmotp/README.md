# 国密OTP (gmotp)

OneLauncher 插件：离线计算国密 GUOMI-TOTP 动态口令。

参考实现：[evalexp/infosecotp](https://github.com/evalexp/infosecotp) 的 `otp` 包。
本插件只实现 CLI 的 `parse --string` 能力，其余属性全部使用 Go 侧默认值。

## 用法

```text
gmotp: <secret>
```

`secret` 为二维码内容或已知字段：

```text
sn|username|randomNumber|userSeed
```

示例：

```text
gmotp: sn-001|user01|18374650293847561234|7oNv4Hx95ZPZ52bRQhHc5LrbRE3te3MwsB2orxIbNP8=
```

插件会显示当前与下个周期的 6 位动态口令，回车复制到剪贴板。

## 默认属性（与 Go 实现一致）

| 属性 | 值 |
| :--- | :--- |
| 本地密钥 | 内置默认密钥 `Eykt1FZjql5InmYcv2EQvq4q1pg=` |
| 时间戳 | 当前机器时间 |
| 口令位数 | 6 |

## 内存擦除（有限，不构成内存安全保证）

- 本地密钥、SM4 密钥、密文、明文、OTP 种子、SM3 工作区、SM4 轮密钥等**二进制中间态**在离开作用域前统一 `fill(0)` 擦除，异常路径同样擦除。
- 解密结果按字节切分 `part1`/`part2`，不转成明文 JS 字符串。
- **无法擦除的部分**：宿主输入框中的原始输入、宿主派发给插件的 JS 字符串、`trim`/`split`/`slice` 产生的字符串副本、QuickJS 字符串/原子表中的副本，以及源码中的内置本地密钥常量。JS 字符串不可变，插件侧无法原地清零。
- 结论：本插件只能降低派生密钥材料的驻留时间，**不能保证 secret 不出现在进程内存或 minidump 中**。真正的内存安全需要宿主配合（以字节缓冲传递 secret、派发后清零输入缓冲、清理 QuickJS 字符串/原子表），或改为由系统凭据库/安全硬件持有密钥。

## 算法链路

```text
secret "sn|username|randomNumber|userSeed"
  → SM4 密钥   HMAC-SM3(key=randomNumber, data=LOCAL_KEY)[:16]
  → 解密种子   SM4-ECB(PKCS7) → "part1|part2"
  → OTP 种子   SM3(part1 || part2) → 32 字节
  → 动态口令   GUOMI-TOTP(seed, counter=ms/60000) → 6 位
```

## 注册

```toml
[plugins.gmotp]
enabled = true
```

`prefix` 与 `name` 可省略，宿主会自动从插件 `metadata` 读取（`gmotp:` / `国密OTP`）。

## 验证

与 Go 参考实现逐字节一致（`infosecotp.exe parse --string`）：

```text
secret  sn-001|user01|18374650293847561234|7oNv4Hx95ZPZ52bRQhHc5LrbRE3te3MwsB2orxIbNP8=
time    1600000000000
OTP     628291 / 937291
```
