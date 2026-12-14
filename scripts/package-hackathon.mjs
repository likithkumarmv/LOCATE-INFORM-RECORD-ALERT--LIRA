import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
const folder = resolve("artifacts/hackathon/submission");
mkdirSync(folder, { recursive: true });
const files = ["README.md", "docs/HACKATHON.md", "docs/HACKATHON_SETUP.md", "docs/HACKATHON_RELEASE.md", "docs/DOMAIN_DEPLOYMENT.md", "docs/IMPLEMENTATION_STATUS.md", "render.hackathon.yaml",
  "artifacts/hackathon/lira-demo.webm", "artifacts/hackathon/case-twin.png", "artifacts/hackathon/rehearsal.json", "artifacts/hackathon/video-check.json"];
const hashes = {};
for (const file of files) {
  const name = basename(file); copyFileSync(file, resolve(folder, name));
  hashes[name] = createHash("sha256").update(readFileSync(file)).digest("hex");
}
writeFileSync(resolve(folder, "SHA256.json"), JSON.stringify(hashes, null, 2));
writeFileSync(resolve(folder, "START_HERE.txt"), "LiRA synthetic hackathon presentation\n\nRead HACKATHON.md for the pitch and screen sequence. Play lira-demo.webm for the captioned backup demo.\nThe code and working relative documentation links are in the GitHub repository.\nThis folder contains selected presentation files only. It is not a source checkout.\nRepository: https://github.com/likithkumarmv/LOCATE-INFORM-RECORD-ALERT--LIRA\nDomain deployment is prepared but not activated.\n");
console.log("Packaged presentation files in " + folder);
