/**
 * Which directories an agent may work in.
 *
 * A person keeps a list of roots they are willing to open; a workbench picks
 * one directory under one of those roots. Nothing else qualifies, and a few
 * places never do — the whole disk, the home directory, and OpenBuddy's own
 * data, which holds the model key.
 *
 * Pure functions over strings: whatever resolves symlinks and talks to the
 * disk does so before calling in, and hands the results in here.
 */

export interface PathRules {
  /** The user's home directory, already expanded and normalised. */
  home: string;
  /** Where OpenBuddy keeps its own data. */
  dataDirectory: string;
}

export type DirectoryCheck =
  | { ok: true; path: string }
  | {
      ok: false;
      code:
        | "not-absolute"
        | "too-broad"
        | "protected"
        | "not-allowed";
      message: string;
    };

/**
 * `~` expands, `.` and `..` collapse, and no trailing slash remains except on
 * the root itself. Null for anything that is not an absolute path.
 */
export function normalizePath(input: string, home: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  let value = trimmed;
  if (value === "~") value = home;
  else if (value.startsWith("~/")) value = home + value.slice(1);
  if (!value.startsWith("/")) return null;

  const segments: string[] = [];
  for (const segment of value.split("/")) {
    if (!segment || segment === ".") continue;
    if (segment === "..") segments.pop();
    else segments.push(segment);
  }
  return `/${segments.join("/")}`;
}

/** True when `candidate` is `root` itself or lies somewhere under it. */
export function isWithin(candidate: string, root: string): boolean {
  if (root === "/") return true;
  return candidate === root || candidate.startsWith(`${root}/`);
}

/** True when `inner` lies somewhere under `outer` (or is it). */
export function contains(outer: string, inner: string): boolean {
  return isWithin(inner, outer);
}

/** Places that must never be handed to an agent, whatever a person asks. */
function refuseBroadOrOwn(
  path: string,
  rules: PathRules,
): DirectoryCheck | null {
  // The home directory, and anything above it, is everything a person has.
  if (path === "/" || isWithin(rules.home, path)) {
    return {
      ok: false,
      code: "too-broad",
      message: "不能把整个磁盘或用户主目录交给 Agent,请选一个具体的项目目录",
    };
  }
  if (path === rules.dataDirectory || isWithin(path, rules.dataDirectory)) {
    return {
      ok: false,
      code: "protected",
      message:
        "这里是 OpenBuddy 存放自己数据的地方(包括模型 Key),不能交给 Agent",
    };
  }
  return null;
}

/**
 * May this directory be added to the allow-list? It still counts if it
 * contains OpenBuddy's data — a whole code folder usually does — because
 * nothing below the data directory itself may be chosen; `containsData` says
 * so, for the interface to warn about.
 */
export function checkAllowedRoot(
  input: string,
  rules: PathRules,
): DirectoryCheck {
  const path = normalizePath(input, rules.home);
  if (!path) {
    return {
      ok: false,
      code: "not-absolute",
      message: "请填写绝对路径,例如 /Users/you/projects 或 ~/projects",
    };
  }
  return refuseBroadOrOwn(path, rules) ?? { ok: true, path };
}

/** A working directory has to be one of the roots or somewhere under one. */
export function checkWorkingDirectory(
  input: string,
  rules: PathRules,
  allowedRoots: readonly string[],
): DirectoryCheck {
  const path = normalizePath(input, rules.home);
  if (!path) {
    return {
      ok: false,
      code: "not-absolute",
      message: "请填写绝对路径,例如 /Users/you/projects/xxx 或 ~/projects/xxx",
    };
  }
  const refused = refuseBroadOrOwn(path, rules);
  if (refused) return refused;

  const allowed = allowedRoots.some((root) => isWithin(path, root));
  if (!allowed) {
    return {
      ok: false,
      code: "not-allowed",
      message: "只能使用允许清单里某个目录或它的子目录;先到设置页把它加进去",
    };
  }
  return { ok: true, path };
}

/** Does this directory hold OpenBuddy's data inside it? */
export function containsDataDirectory(path: string, rules: PathRules): boolean {
  return contains(path, rules.dataDirectory);
}
