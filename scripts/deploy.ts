// Builds the admin app and deploys it to one environment: `node scripts/deploy.ts staging|production`.
// The repository's Wrangler config holds no account-specific value, so this patches the build's
// generated config with the host, the Access settings and the bindings from the environment
// (the GitHub environment's variables and secrets in `release.yml`), then deploys that.
// `--dry-run` builds, patches and runs `wrangler deploy --dry-run` without uploading.
// @effect-diagnostics nodeBuiltinImport:off - standalone Node tooling runs before workspace dependencies resolve.
import * as NodeChildProcess from "node:child_process";
import * as NodeFs from "node:fs";
import * as NodeOs from "node:os";
import * as NodePath from "node:path";

const target = process.argv[2];
const dryRun = process.argv.includes("--dry-run");
if (target !== "staging" && target !== "production") {
  console.error("usage: node scripts/deploy.ts staging|production [--dry-run]");
  process.exit(2);
}

const REQUIRED_VARS = [
  "ADMIN_WORKER",
  "ADMIN_HOST",
  "ACCESS_TEAM_DOMAIN",
  "ACCESS_AUD",
  "DATA_SOURCE",
  "OPS_DB_ID",
] as const;
const LIVE_VARS = ["STORAGE_SERVICE", "STORAGE_ADMIN_HOST", "ALERTS_DB_ID"] as const;
const REQUIRED_SECRETS = ["ALLOWED_EMAILS"] as const;
const LIVE_SECRETS = ["ADMIN_READ_TOKEN"] as const;
const DEPLOY_SECRETS = dryRun ? [] : (["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"] as const);

const env = (name: string) => process.env[name]?.trim() ?? "";
const live = env("DATA_SOURCE") === "live";
const required = [
  ...REQUIRED_VARS,
  ...REQUIRED_SECRETS,
  ...DEPLOY_SECRETS,
  ...(live ? [...LIVE_VARS, ...LIVE_SECRETS] : []),
];
const missing = required.filter((name) => env(name) === "");
if (missing.length > 0) {
  console.error(
    `deploy ${target}: set these on the GitHub environment "${target}" first: ${missing.join(", ")}`,
  );
  process.exit(1);
}
if (env("DATA_SOURCE") !== "live" && env("DATA_SOURCE") !== "mock") {
  console.error(`deploy ${target}: DATA_SOURCE must be live or mock`);
  process.exit(1);
}

const run = (command: string, args: string[], cwd: string) => {
  const result = NodeChildProcess.spawnSync(command, args, { cwd, stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

const app = NodePath.resolve(import.meta.dirname, "..", "apps", "admin");
run("vp", ["run", "build"], app);

const configPath = NodePath.join(app, ".svelte-kit", "cloudflare", "worker", "wrangler.json");
const config = JSON.parse(NodeFs.readFileSync(configPath, "utf8")) as Record<string, unknown>;
// Never a public workers.dev or preview URL: the Access-protected host is the only way in.
Object.assign(config, {
  name: env("ADMIN_WORKER"),
  workers_dev: false,
  preview_urls: false,
  routes: [{ pattern: env("ADMIN_HOST"), custom_domain: true }],
  vars: {
    DATA_SOURCE: env("DATA_SOURCE"),
    ACCESS_TEAM_DOMAIN: env("ACCESS_TEAM_DOMAIN"),
    ACCESS_AUD: env("ACCESS_AUD"),
    ...(live ? { STORAGE_ADMIN_HOST: env("STORAGE_ADMIN_HOST") } : {}),
  },
  d1_databases: [
    { binding: "OPS_DB", database_id: env("OPS_DB_ID") },
    ...(live ? [{ binding: "ALERTS_DB", database_id: env("ALERTS_DB_ID") }] : []),
  ],
  services: live ? [{ binding: "STORAGE", service: env("STORAGE_SERVICE") }] : [],
});
NodeFs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);

const secretsDir = NodeFs.mkdtempSync(NodePath.join(NodeOs.tmpdir(), "kofra-admin-deploy-"));
const secretsPath = NodePath.join(secretsDir, "secrets.json");
const secrets = Object.fromEntries(
  [...REQUIRED_SECRETS, ...(live ? LIVE_SECRETS : [])].map((name) => [name, env(name)]),
);
NodeFs.writeFileSync(secretsPath, JSON.stringify(secrets), { mode: 0o600 });
try {
  run(
    "vp",
    [
      "exec",
      "wrangler",
      "deploy",
      "--config",
      configPath,
      ...(dryRun ? ["--dry-run"] : ["--secrets-file", secretsPath]),
    ],
    app,
  );
} finally {
  NodeFs.rmSync(secretsDir, { recursive: true, force: true });
}
console.log(
  `deploy ${target}: ${dryRun ? "dry run passed" : `deployed to https://${env("ADMIN_HOST")}`}`,
);
