// Minimum Node.js runtime guard for native TypeScript execution.
export const MIN_NODE_MAJOR = 24;

export function isSupportedNodeVersion(version = process.versions.node) {
  const major = Number(String(version).split(".")[0]);
  return Number.isInteger(major) && major >= MIN_NODE_MAJOR;
}

export function ensureNodeVersion(version = process.versions.node) {
  if (!isSupportedNodeVersion(version)) {
    console.error(
      `Orbit requires Node.js >= ${MIN_NODE_MAJOR} (current: ${version}).`,
    );
    process.exit(1);
  }
}
