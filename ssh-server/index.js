// ==============================================================================
// OneLauncher 插件: SSH 服务器快速连接
//
// 数据来源: ~/.ssh/known_hosts（在 on_setup 阶段一次性解析、去重并固化为持久常量）
// 触发前缀: ssh:
// 条目 id:  连接地址本身（无用户名时为 host，输入带 user@ 时为 user@host），用于 Tab 补全
// 回车动作: 通过 Windows Terminal（可回退系统默认终端）执行 ssh 连接
// ==============================================================================

export const metadata = {
  name: "SSH 服务器",
  prefix: "ssh:",
  default_config: {
    // 未在输入中指定 user@ 时使用的默认用户名
    default_user: "",
    // 追加到每条 ssh 命令的默认参数（空白分隔，支持引号）
    default_args: "",
    // 自定义 known_hosts 路径；留空则使用 ~/.ssh/known_hosts
    known_hosts_path: "",
    // 终端: auto = 优先 Windows Terminal，未找到时回退系统默认终端；wt = 强制 Windows Terminal；cmd = cmd start
    terminal: "auto",
  },
};

const BADGE = "SSH";
const DEFAULT_PORT = 22;

// on_setup 阶段构建的持久服务器常量，元素: { host, port, index }
// 按 known_hosts 中最后出现的位置倒序排列（越靠后越新）
let SERVERS = [];
let LOAD_ERROR = "";
let SKIPPED_PATTERNS = 0;

let HOME_DIR = "";
let SSH_EXE = "ssh";
let WT_EXE = "";

export function on_setup() {
  const cfg = self.get_config();
  SERVERS = [];
  LOAD_ERROR = "";
  SKIPPED_PATTERNS = 0;
  HOME_DIR = resolveHome();
  SSH_EXE = findExecutable("ssh.exe") || findExecutable("ssh") || systemSshPath() || "ssh";
  WT_EXE = findExecutable("wt.exe") || systemWtPath();

  if (!HOME_DIR) {
    SERVERS = [];
    LOAD_ERROR = "无法确定用户主目录";
    console.warn(LOAD_ERROR);
    return;
  }

  const path = resolveKnownHostsPath(cfg);
  try {
    const text = launcher.fs.read_text(path);
    if (typeof text !== "string") {
      LOAD_ERROR = "未找到 known_hosts: " + path;
      console.warn(LOAD_ERROR);
      return;
    }

    const parsed = parseKnownHosts(text);
    SERVERS = parsed.servers;
    SKIPPED_PATTERNS = parsed.skipped;
    LOAD_ERROR = "";
    console.info(
      "已载入 " +
        SERVERS.length +
        " 台 SSH 服务器 (" +
        path +
        ")" +
        (SKIPPED_PATTERNS > 0 ? "，跳过 " + SKIPPED_PATTERNS + " 个哈希/通配记录" : "")
    );
  } catch (err) {
    SERVERS = [];
    LOAD_ERROR = "读取 known_hosts 失败: " + err;
    console.error(LOAD_ERROR);
  }
}

export function on_query(input) {
  const raw = (input || "").trim();

  if (!SERVERS.length) {
    return [
      {
        id: "ssh_no_servers",
        title: LOAD_ERROR || "没有可用的 SSH 服务器",
        subtitle: LOAD_ERROR
          ? "请确认 ~/.ssh/known_hosts 存在，或在插件配置中指定 known_hosts_path"
          : "known_hosts 中没有可用的主机记录；哈希/通配条目无法还原为具体地址",
        icon: "warn",
        badge: BADGE,
        payload: null,
      },
    ];
  }

  const query = parseQuery(raw);
  const hostQuery = query.host.toLowerCase();
  const cfg = self.get_config();

  const matches = hostQuery
    ? SERVERS.filter((server) => server.host.toLowerCase().startsWith(hostQuery))
    : SERVERS;

  return matches.map((server) => {
    // id 即连接地址本身：输入带用户名时保留 user@，保证 Tab 补全后仍是完整目标
    const id = query.user ? query.user + "@" + server.host : server.host;
    const args = buildSshArgs(server, query.user, query.args, cfg);
    return {
      id,
      title: id,
      subtitle: "ssh " + formatArgs(args),
      icon: "terminal",
      badge: BADGE,
      payload: {
        host: server.host,
        port: server.port,
        user: query.user,
        args: query.args,
      },
    };
  });
}

export function on_select(item) {
  const payload = item && item.payload;
  if (!payload || !payload.host) return;

  try {
    const server = {
      host: payload.host,
      port: Number(payload.port) || DEFAULT_PORT,
    };
    const args = buildSshArgs(
      server,
      payload.user || "",
      Array.isArray(payload.args) ? payload.args : [],
      self.get_config()
    );

    console.info("启动 SSH: ssh " + formatArgs(args));
    if (!launchInTerminal(args)) {
      launcher.message_box(
        "无法启动 SSH 终端，请确认 ssh.exe 在 PATH 中可用。",
        "SSH 连接失败",
        "error"
      );
    }
  } catch (err) {
    launcher.message_box("SSH 连接启动异常:\n" + err, "SSH 连接失败", "error");
  }
}

// ------------------------------------------------------------------------------
// 查询解析
// ------------------------------------------------------------------------------

/**
 * 解析查询：`[user@]host [ssh args...]`
 * - `ssh: `        -> { user: "", host: "", args: [] }
 * - `ssh: test@`   -> { user: "test", host: "", args: [] }
 * - `ssh: test.com -p 2222` -> { user: "", host: "test.com", args: ["-p", "2222"] }
 */
function parseQuery(raw) {
  const tokens = splitArgs(raw);
  if (!tokens.length) return { user: "", host: "", args: [] };

  let target = tokens[0];
  const args = tokens.slice(1);
  let user = "";

  const at = target.indexOf("@");
  if (at >= 0) {
    user = target.slice(0, at);
    target = target.slice(at + 1);
  }

  return { user, host: target, args };
}

/**
 * 构建 ssh 参数数组：`[default_args] [-p known_port] [typed args] [user@]host`
 * 用户名优先级：输入中的 user@ > 参数中的 -l > default_user 配置
 */
function buildSshArgs(server, typedUser, typedArgs, cfg) {
  const defaultArgs = splitArgs(cfg.default_args);
  const allUserArgs = defaultArgs.concat(typedArgs);
  const args = defaultArgs.slice();

  // known_hosts 记录了非 22 端口且用户未显式指定端口时，自动补上 -p
  if (server.port !== DEFAULT_PORT && !hasExplicitPort(allUserArgs)) {
    args.push("-p", String(server.port));
  }

  for (let i = 0; i < typedArgs.length; i++) {
    args.push(typedArgs[i]);
  }

  let user = typedUser || "";
  if (!user && !hasUserOption(allUserArgs)) {
    user = String(cfg.default_user || "").trim();
  }

  args.push(user ? user + "@" + server.host : server.host);
  return args;
}

/** 是否显式指定了 SSH 端口（-p / -P / -o Port=） */
function hasExplicitPort(args) {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "-p" || arg === "-P") return true;
    if (/^-[pP]\d+$/.test(arg)) return true;
    if (arg === "-o" && /^port\s*=/i.test(args[i + 1] || "")) return true;
    if (/^-o\s*port\s*=/i.test(arg)) return true;
  }
  return false;
}

/** 是否显式指定了登录用户（-l） */
function hasUserOption(args) {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "-l" || /^-l./.test(args[i])) return true;
  }
  return false;
}

/** 按空白拆分参数，支持单/双引号包裹含空格的值 */
function splitArgs(value) {
  const text = String(value || "").trim();
  if (!text) return [];

  const out = [];
  let current = "";
  let quote = "";

  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (quote) {
      if (ch === quote) {
        quote = "";
      } else {
        current += ch;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current) {
        out.push(current);
        current = "";
      }
    } else {
      current += ch;
    }
  }

  if (current) out.push(current);
  return out;
}

/** 供 subtitle 展示的命令文本（含空格参数加引号） */
function formatArgs(args) {
  return args
    .map((arg) => (/\s/.test(arg) ? '"' + arg.replace(/"/g, '\\"') + '"' : arg))
    .join(" ");
}

// ------------------------------------------------------------------------------
// known_hosts 解析
// ------------------------------------------------------------------------------

function parseKnownHosts(text) {
  const byHost = new Map();
  let skipped = 0;
  const lines = String(text).split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.charAt(0) === "#") continue;

    const fields = line.split(/\s+/);
    if (fields.length < 2) continue;

    // @cert-authority / @revoked 标记行不是普通服务器记录
    if (fields[0].charAt(0) === "@") {
      skipped++;
      continue;
    }

    const patterns = fields[0].split(",");
    for (let j = 0; j < patterns.length; j++) {
      const parsed = parseHostPattern(patterns[j]);
      if (!parsed) {
        skipped++;
        continue;
      }
      // 同名主机去重，保留 known_hosts 中最后出现（最近）的记录
      byHost.set(parsed.host.toLowerCase(), {
        host: parsed.host,
        port: parsed.port,
        index: i,
      });
    }
  }

  const servers = Array.from(byHost.values());
  servers.sort((a, b) => b.index - a.index);
  return { servers, skipped };
}

/**
 * 解析单个主机模式：
 * - `example.com`          -> { host: "example.com", port: 22 }
 * - `[example.com]:2222`   -> { host: "example.com", port: 2222 }
 * - 哈希主机名 `|1|...`、通配模式、否定模式无法还原为具体地址，返回 null
 */
function parseHostPattern(pattern) {
  const raw = (pattern || "").trim();
  if (!raw) return null;
  if (raw.charAt(0) === "!" || raw.charAt(0) === "|") return null;
  if (raw.indexOf("*") >= 0 || raw.indexOf("?") >= 0) return null;

  let host = raw;
  let port = DEFAULT_PORT;

  const bracketed = /^\[([^\]]+)\](?::(\d+))?$/.exec(raw);
  if (bracketed) {
    host = bracketed[1];
    port = bracketed[2] ? parseInt(bracketed[2], 10) : DEFAULT_PORT;
  }

  if (!host) return null;
  if (!(port >= 1 && port <= 65535)) port = DEFAULT_PORT;
  return { host, port };
}

// ------------------------------------------------------------------------------
// 环境与终端
// ------------------------------------------------------------------------------

/**
 * 在终端中启动交互式 ssh：
 * - auto/wt: 优先通过 Windows Terminal 新建窗口（Worker 进程带 CREATE_NO_WINDOW，不能直接运行交互式 ssh）
 * - 找不到 Windows Terminal 或启动失败时回退到 `cmd /c start`（使用系统默认终端）
 */
function launchInTerminal(sshArgs) {
  const mode = String(self.get_config().terminal || "auto").trim().toLowerCase();

  if (mode !== "cmd") {
    const wt = WT_EXE || (mode === "wt" ? "wt.exe" : "");
    if (wt) {
      if (launcher.shell.spawn(wt, [SSH_EXE].concat(sshArgs))) return true;
      console.warn("Windows Terminal 启动失败，回退到系统默认终端");
    }
  }

  return launcher.shell.spawn("cmd.exe", ["/c", "start", "", SSH_EXE].concat(sshArgs));
}

function resolveHome() {
  const env = launcher.env;
  const userProfile = env.get("USERPROFILE");
  if (userProfile) return userProfile;

  const home = env.get("HOME");
  if (home) return home;

  return (env.get("HOMEDRIVE") || "") + (env.get("HOMEPATH") || "");
}

function resolveKnownHostsPath(cfg) {
  const custom = String(cfg.known_hosts_path || "").trim();
  if (custom) return expandHome(custom);

  return HOME_DIR.replace(/[\\/]+$/, "") + "/.ssh/known_hosts";
}

function expandHome(path) {
  if (path === "~") return HOME_DIR;
  if (path.startsWith("~/") || path.startsWith("~\\")) return HOME_DIR + path.slice(1);
  return path;
}

function findExecutable(name) {
  const path = launcher.env.get("PATH") || "";
  const dirs = path.split(";");

  for (let i = 0; i < dirs.length; i++) {
    let dir = dirs[i].trim();
    if (dir.charAt(0) === '"' && dir.charAt(dir.length - 1) === '"') {
      dir = dir.slice(1, -1);
    }
    if (!dir) continue;

    const candidate = dir.replace(/[\\/]+$/, "") + "\\" + name;
    if (launcher.fs.exists(candidate)) return candidate;
  }

  return "";
}

function systemSshPath() {
  const root = launcher.env.get("SystemRoot") || launcher.env.get("windir") || "C:\\Windows";
  const candidate = root.replace(/[\\/]+$/, "") + "\\System32\\OpenSSH\\ssh.exe";
  return launcher.fs.exists(candidate) ? candidate : "";
}

function systemWtPath() {
  const localAppData = launcher.env.get("LOCALAPPDATA");
  if (!localAppData) return "";

  const candidate = localAppData.replace(/[\\/]+$/, "") + "\\Microsoft\\WindowsApps\\wt.exe";
  return launcher.fs.exists(candidate) ? candidate : "";
}
