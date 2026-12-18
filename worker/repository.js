const REPOSITORY_OWNER = "niculeseunicolau";
const REPOSITORY_NAME = "niculeseu-nicolau-site";
const DEFAULT_REF = "main";
const MAX_FILE_BYTES = 16000;
const SAFE_PATH = /^[A-Za-z0-9._/-]{1,240}$/;
const BLOCKED_SEGMENT = /^(?:\.git|\.env(?:\..*)?|\.dev\.vars)$/i;
const BLOCKED_NAME = /(?:^|[._-])(?:secret|credentials?|password|private|token)(?:[._-]|$)/i;
const BLOCKED_EXTENSION = /\.(?:pem|key|p12|pfx|der)$/i;
const ALLOWED_ROOT_FILES = new Set(["README.md"]);
const ALLOWED_PREFIXES = ["worker/", "tests/", "docs/operating-model/"];
const BACKBLAZE_B2_MCP_FILES = new Set([
  "docs/deployment/cloudflare-workers.md",
  "docs/references/deployment/cloudflare-workers.md",
  "deploy/cloudflare-worker/README.md",
  "deploy/cloudflare-worker/worker.ts"
]);
const GENBLAZE_FILES = new Set([
  "docs/features/manifest-provenance.md",
  "docs/features/object-storage.md",
  "docs/features/pipeline.md",
  "docs/features/trust-modes.md",
  "docs/features/model-registry.md"
]);

function resolveRepositoryTarget(path) {
  const b2Prefix = "backblaze-labs/b2-mcp/";
  if (path.startsWith(b2Prefix)) {
    const filePath = path.slice(b2Prefix.length);
    if (!BACKBLAZE_B2_MCP_FILES.has(filePath)) throw new Error("REPOSITORY_PATH_NOT_ALLOWLISTED");
    return { owner: "backblaze-labs", repository: "b2-mcp", path: filePath };
  }
  const genblazePrefix = "backblaze-labs/genblaze/";
  if (path.startsWith(genblazePrefix)) {
    const filePath = path.slice(genblazePrefix.length);
    if (!GENBLAZE_FILES.has(filePath)) throw new Error("REPOSITORY_PATH_NOT_ALLOWLISTED");
    return { owner: "backblaze-labs", repository: "genblaze", path: filePath };
  }
  if (ALLOWED_ROOT_FILES.has(path) || ALLOWED_PREFIXES.some(prefix => path.startsWith(prefix))) {
    return { owner: REPOSITORY_OWNER, repository: REPOSITORY_NAME, path };
  }
  throw new Error("REPOSITORY_PATH_NOT_ALLOWLISTED");
}

export async function readPublicRepositoryFile({ path, fetchImpl = fetch } = {}) {
  const normalizedPath = String(path || "").trim();
  if (!SAFE_PATH.test(normalizedPath)
      || normalizedPath.startsWith("/")
      || normalizedPath.split("/").some(segment => !segment || segment === "." || segment === "..")) {
    throw new Error("REPOSITORY_PATH_INVALID");
  }
  const target = resolveRepositoryTarget(normalizedPath);
  const segments = target.path.split("/");
  const basename = segments[segments.length - 1];
  if (segments.some(segment => BLOCKED_SEGMENT.test(segment) || BLOCKED_NAME.test(segment))
      || BLOCKED_NAME.test(basename)
      || BLOCKED_EXTENSION.test(basename)) {
    throw new Error("REPOSITORY_PATH_BLOCKED");
  }

  const encodedPath = segments.map(encodeURIComponent).join("/");
  const url = "https://api.github.com/repos/" + target.owner + "/" + target.repository
    + "/contents/" + encodedPath + "?ref=" + DEFAULT_REF;
  const response = await fetchImpl(url, {
    method: "GET",
    headers: {
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "Pechoty-Repository-Reader"
    }
  });

  if (response.status === 404) throw new Error("REPOSITORY_FILE_NOT_FOUND");
  if (response.status === 403) throw new Error("GITHUB_API_RATE_LIMIT_OR_FORBIDDEN");
  if (!response.ok) throw new Error("GITHUB_API_HTTP_" + response.status);

  const item = await response.json();
  if (!item || item.type !== "file" || typeof item.content !== "string") {
    throw new Error("REPOSITORY_PATH_NOT_A_FILE");
  }
  const size = Number(item.size);
  if (!Number.isSafeInteger(size) || size < 0 || size > MAX_FILE_BYTES) {
    throw new Error("REPOSITORY_FILE_SIZE_LIMIT");
  }
  if (item.encoding !== "base64") throw new Error("REPOSITORY_FILE_ENCODING_UNSUPPORTED");

  let binary;
  try {
    const bytes = Uint8Array.from(atob(item.content.replace(/\s/g, "")), char => char.charCodeAt(0));
    if (bytes.byteLength !== size) throw new Error("REPOSITORY_FILE_SIZE_MISMATCH");
    binary = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch (error) {
    if (String(error.message || error).startsWith("REPOSITORY_")) throw error;
    throw new Error("REPOSITORY_FILE_NOT_UTF8");
  }

  if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,}|sk-[A-Za-z0-9]{20,}/.test(binary)) {
    throw new Error("REPOSITORY_CONTENT_SECRET_PATTERN_BLOCKED");
  }

  return {
    read_only: true,
    repository: target.owner + "/" + target.repository,
    path: target.path,
    ref: DEFAULT_REF,
    sha: String(item.sha || ""),
    size_bytes: size,
    content: binary,
    source: "github_public_contents_api"
  };
}
