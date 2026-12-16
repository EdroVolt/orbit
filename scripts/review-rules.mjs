// Check names only. Never read private files or print their contents in CI.
export function restrictedPath(path) {
  const normalized = path.replaceAll("\\", "/").toLowerCase();
  const name = normalized.split("/").at(-1);
  return (
    /(^|\/)(data|node_modules|dist)\//.test(normalized) ||
    /(^|\/)(\.claude\/settings\.local\.json|\.(agents|codex)\/hooks\.json)$/.test(
      normalized,
    ) ||
    (name !== ".env.example" && /^\.env($|\.)/.test(name)) ||
    /\.(db(-.*)?|sqlite.*|pem|key|pfx|log)$/.test(name) ||
    /^(client_secret.*|google-client|credentials|token)\.json$/.test(name)
  );
}

export function annotation(file, line, message) {
  const escape = (s) =>
    s.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
  const path = escape(file).replaceAll(":", "%3A").replaceAll(",", "%2C");
  return `::error file=${path},line=${line}::${escape(message)}`;
}
