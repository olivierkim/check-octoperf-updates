import { pathToFileURL } from 'node:url';

const DOWNLOAD_URL = 'https://api.octoperf.com/doc/on-premise-infra/download/';
const MARKDOWN_URL = `${DOWNLOAD_URL.slice(0, -1)}.md`;
const CHART_URL = 'https://helm.octoperf.com/index.yaml';
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function compareVersions(left, right) {
  const a = left.split('.').map(BigInt);
  const b = right.split('.').map(BigInt);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
  }
  return 0;
}

export function latestVersion(markdown) {
  const section = markdown.match(/^#{1,6}[ \t]+Previous versions[ \t]*\r?$([\s\S]*?)(?=^#{1,6}[ \t]|(?![\s\S]))/m);
  if (!section) throw new Error('OctoPerf previous versions section not found');
  const versions = [...section[1].matchAll(/^\|\s*\[(\d+\.\d+\.\d+)\]\([^)]+\)\s*\|/gm)]
    .map(match => match[1])
    .filter(version => VERSION.test(version));
  if (!versions.length) throw new Error('No stable versions found in OctoPerf download table');
  return versions.reduce((latest, version) => compareVersions(version, latest) > 0 ? version : latest);
}

export function chartContainsVersion(index, version) {
  if (!VERSION.test(version)) throw new Error('Invalid version');
  const section = index.match(/^  kubernetes-agent:[ \t]*\r?$([\s\S]*?)(?=^  [A-Za-z0-9_-]+:[ \t]*\r?$|^\S|(?![\s\S]))/m);
  if (!section) throw new Error('kubernetes-agent chart section not found');
  const entries = section[1].split(/^  - /m).slice(1);
  if (!entries.length) throw new Error('No kubernetes-agent chart entries found');
  return entries.some(entry =>
    /^    name:\s*kubernetes-agent\s*$/m.test(entry) &&
    [...entry.matchAll(/^    version:\s*(\S+)\s*$/gm)].some(match => match[1] === version)
  );
}

async function getText(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Failed to fetch ${url}: HTTP ${response.status}`);
  return response.text();
}

async function githubRequest(url, token, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'octoperf-version-monitor',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`GitHub API request failed: HTTP ${response.status}: ${await response.text()}`);
  return response.json();
}

export async function notifyVersion(version, repository, token, request = githubRequest) {
  if (!VERSION.test(version)) throw new Error('Invalid version');
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) {
    throw new Error('Invalid GitHub repository');
  }
  if (!token) throw new Error('GH_TOKEN is required');

  const endpoint = `https://api.github.com/repos/${repository}/issues`;
  const title = `Nouvelle version OctoPerf : ${version}`;
  for (let page = 1; ; page++) {
    const issues = await request(`${endpoint}?state=all&per_page=100&page=${page}`, token);
    if (!Array.isArray(issues)) throw new Error('Unexpected GitHub issues response');
    const existing = issues.find(issue => !issue.pull_request && issue.title === title);
    if (existing) {
      console.log(`Issue already exists: ${existing.html_url}`);
      return existing;
    }
    if (issues.length < 100) break;
  }

  const issue = await request(endpoint, token, {
    method: 'POST',
    body: JSON.stringify({
      title,
      body: `@olivierkim @tlarmier\n\nLa version OctoPerf **${version}** est disponible et le chart Helm \`kubernetes-agent\` correspondant est publié.\n\n- [Téléchargements OctoPerf](${DOWNLOAD_URL})\n- [Index Helm OctoPerf](${CHART_URL})`,
    }),
  });
  console.log(`Issue created: ${issue.html_url}`);
  return issue;
}

async function main() {
  const [markdown, index] = await Promise.all([getText(MARKDOWN_URL), getText(CHART_URL)]);
  const version = latestVersion(markdown);
  if (!chartContainsVersion(index, version)) {
    throw new Error(`Chart kubernetes-agent ${version} is not available`);
  }
  console.log(`Latest OctoPerf version: ${version}`);
  await notifyVersion(version, process.env.GH_REPOSITORY || '', process.env.GH_TOKEN || '');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
