import test from 'node:test';
import assert from 'node:assert/strict';
import { chartContainsVersion, latestVersion, notifyVersion } from './check-octoperf.mjs';

test('selects the numerically latest stable version from the download table', () => {
  const markdown = `# Other
| [99.0.0](other) |
# Previous versions
| Version | HTTP |
|---|---|
| [18.9.0](a) | x |
| [18.10.0](b) | x |
# Next
| [100.0.0](other) |`;
  assert.equal(latestVersion(markdown), '18.10.0');
  assert.throws(() => latestVersion('# Previous versions\nNo releases'));
});

test('only matches the version of the kubernetes-agent chart', () => {
  const index = `entries:
  enterprise-edition:
  - name: enterprise-edition
    version: 18.2.0
  kubernetes-agent:
  - annotations:
      category: Agent
    appVersion: 18.2.0
    name: kubernetes-agent
    version: 18.1.0
generated: today`;
  assert.equal(chartContainsVersion(index, '18.1.0'), true);
  assert.equal(chartContainsVersion(index, '18.2.0'), false);
  assert.throws(() => chartContainsVersion('entries: {}', '18.1.0'));
});

test('creates an issue with both mentions only when no issue exists', async () => {
  const calls = [];
  const request = async (url, token, options = {}) => {
    calls.push({ url, token, options });
    return options.method === 'POST' ? { html_url: 'https://example.test/1' } : [];
  };
  await notifyVersion('18.1.0', 'owner/repo', 'token', request);
  const issue = JSON.parse(calls[1].options.body);
  assert.equal(issue.title, 'Nouvelle version OctoPerf : 18.1.0');
  assert.match(issue.body, /@olivierkim @tlarmier/);
  assert.equal(calls.length, 2);
});

test('does not recreate a closed issue or confuse a pull request with an issue', async () => {
  const issues = [
    { title: 'Nouvelle version OctoPerf : 18.1.0', pull_request: {} },
    { title: 'Nouvelle version OctoPerf : 18.1.0', state: 'closed', html_url: 'https://example.test/1' },
  ];
  let calls = 0;
  await notifyVersion('18.1.0', 'owner/repo', 'token', async () => { calls++; return issues; });
  assert.equal(calls, 1);
});
