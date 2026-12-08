# 极速计算器 (calculator)

OneLauncher 插件：在启动器输入框中直接计算数学表达式，回车把结果复制到剪贴板。

## 用法

```text
= <表达式>
```

示例：

| 输入 | 结果 |
| --- | --- |
| `= 2^10` | 1024 |
| `= sqrt(144)+1` | 13 |
| `= 50%*200` | 100 |
| `= sin(pi/2)` | 1 |

支持的语法：

- 四则运算 `+ - * /`、括号、幂 `^`（内部转换为 `**`）
- 百分号：`50%` 按 `50/100` 计算
- 常量：`pi` / `PI`、`e` / `E`
- 函数：`sin` `cos` `tan` `asin` `acos` `atan` `sqrt` `cbrt` `abs` `round` `floor` `ceil` `log` `log10` `log2` `pow` `exp`

输入为空、语法不完整或包含白名单外字符时不会返回结果。

## 配置

```toml
[plugins.calculator.config]
precision = 6
```

| 字段 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `precision` | number | `6` | 结果保留的小数位数，格式化后自动去掉末尾的 0 |

> `auto_copy` 为预留字段，当前版本回车始终复制结果。

## 行为

- 计算结果作为唯一条目显示，副标题回显原表达式。
- 回车把结果写入系统剪贴板。
- 表达式会经过字符白名单与关键字黑名单校验，仅允许上述数学函数和常量。

## 注册

```toml
[plugins.calculator]
enabled = true
prefix = "="
name = "极速计算器"
path = "plugins/calculator"
```

## 验证

```bash
one-launcher.exe -plugin plugins/calculator -input "= 2^10"
one-launcher.exe -plugin plugins/calculator -input "= sqrt(144)+1" -select 0
```
