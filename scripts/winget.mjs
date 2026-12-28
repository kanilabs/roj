#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Write the winget manifests of a published release into build/winget/, to
// submit to github.com/microsoft/winget-pkgs:
//
//   scripts/winget.mjs                 for the published release of this version
//   scripts/winget.mjs SHA256SUMS      from a checksum file, to test
import {mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const {version} = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const {bundle} = JSON.parse(readFileSync(join(root, 'desktop/src-tauri/tauri.conf.json'), 'utf8'));
const release = `https://github.com/kanilabs/roj/releases/download/v${version}`;
const id = 'KaniLabs.Roj';
const schema = '1.10.0';

async function checksums() {
    if (process.argv[2])
        return readFileSync(process.argv[2], 'utf8');
    const answer = await fetch(`${release}/SHA256SUMS`);
    if (!answer.ok)
        throw new Error(`${answer.url}: ${answer.status}. Is version ${version} published?`);
    return answer.text();
}

const installers = [...(await checksums()).matchAll(/^([0-9a-f]{64}) [ *](Roj-Windows-(.+)-(x64|arm64)-setup\.exe)\r?$/gm)]
    .filter(([, , , v]) => v === version);
if (!installers.length)
    throw new Error(`no Windows installer of version ${version} in SHA256SUMS`);

const manifest = (type, lines) => `# yaml-language-server: $schema=https://aka.ms/winget-manifest.${type}.${schema}.schema.json
PackageIdentifier: ${id}
PackageVersion: ${version}
${lines}
ManifestType: ${type}
ManifestVersion: ${schema}
`;
const files = {
    [`${id}.yaml`]: manifest('version', 'DefaultLocale: en-US'),
    // "Roj" is the name of the uninstall entry, by which winget knows an installed copy.
    [`${id}.installer.yaml`]: manifest('installer', `MinimumOSVersion: 10.0.17763.0
InstallerType: nullsoft
Scope: user
UpgradeBehavior: install
ProductCode: Roj
Installers:
${installers.map(([, hash, name, , arch]) => `- Architecture: ${arch}
  InstallerUrl: ${release}/${name}
  InstallerSha256: ${hash.toUpperCase()}`).join('\n')}`),
    [`${id}.locale.en-US.yaml`]: manifest('defaultLocale', `PackageLocale: en-US
Publisher: Kani Labs
PublisherUrl: https://github.com/kanilabs
PublisherSupportUrl: https://github.com/kanilabs/roj/issues
PackageName: Roj
PackageUrl: https://kanilabs.github.io/roj/
License: GPL-3.0-or-later
LicenseUrl: https://github.com/kanilabs/roj/blob/v${version}/LICENSE
ShortDescription: ${bundle.shortDescription}
Description: ${JSON.stringify(bundle.longDescription)}
Tags:
- calendar
- kurdish
- widgets
ReleaseNotesUrl: https://github.com/kanilabs/roj/releases/tag/v${version}`),
};

const folder = join(root, 'build/winget/manifests/k/KaniLabs/Roj', version);
rmSync(join(root, 'build/winget'), {recursive: true, force: true});
mkdirSync(folder, {recursive: true});
for (const [name, text] of Object.entries(files))
    writeFileSync(join(folder, name), text);
console.log(folder);
