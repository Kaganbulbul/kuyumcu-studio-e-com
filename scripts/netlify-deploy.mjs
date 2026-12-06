// Builds on this machine and deploys to Netlify production.
// Netlify runs Linux x64, so the Linux builds of the native database (libsql) and
// photo (sharp) modules are added next to the local ones before building.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, mkdirSync, cpSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const pkg = (name) => JSON.parse(readFileSync(join(root, "node_modules", name, "package.json"), "utf8"));
const run = (cmd, args, cwd = root) => execFileSync(cmd, args, { cwd, stdio: "inherit" });

const libsql = pkg("libsql");
const sharp = pkg("sharp");
const wanted = {
  "@libsql/linux-x64-gnu": libsql.optionalDependencies["@libsql/linux-x64-gnu"],
  "@img/sharp-linux-x64": sharp.optionalDependencies["@img/sharp-linux-x64"],
  "@img/sharp-libvips-linux-x64": sharp.optionalDependencies["@img/sharp-libvips-linux-x64"],
};

const temp = mkdtempSync(join(tmpdir(), "linux-native-"));
try {
  for (const [name, version] of Object.entries(wanted)) {
    const target = join(root, "node_modules", name);
    if (existsSync(join(target, "package.json")) && pkg(name).version === version) continue;
    const file = execFileSync("npm", ["pack", `${name}@${version}`, "--silent"], { cwd: temp, encoding: "utf8" }).trim();
    const out = join(temp, name.replace("/", "__"));
    mkdirSync(out);
    run("tar", ["-xzf", join(temp, file), "-C", out]);
    rmSync(target, { recursive: true, force: true });
    cpSync(join(out, "package"), target, { recursive: true });
    console.log(`added ${name}@${version}`);
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}

run("npx", ["--yes", "netlify-cli@latest", "deploy", "--build", "--prod"]);
