const fs = require("node:fs");
const crypto = require("node:crypto");
const assert = require("node:assert/strict");
const path = require("node:path");

const html = fs.readFileSync(path.join(__dirname, "../Resources/workspace.html"), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
for (const script of scripts) {
  const hash = "'sha256-" + crypto.createHash("sha256").update(script).digest("base64") + "'";
  assert(policy.includes(hash), "CSP hash missing for an inline script");
}
assert(policy.includes("default-src 'none'"));
assert(policy.includes("connect-src 'none'"));
assert(policy.includes("font-src 'none'"));
assert(!policy.includes("unsafe-eval"));
assert(!policy.includes("script-src 'unsafe-inline'"));
assert(!policy.includes("127.0.0.1"));
const react = scripts.find((script) => script.includes("/*work-space-react*/"));
assert(react, "React bundle was not inlined");
assert(!react.includes('localStorage.getItem("hr_react")'));
console.log("PASS: react bundle CSP hashes, connect-src none, screen not hidden by the flag");
