// Permissão única: https://claude.ai/*. O Chrome só revela o endereço das abas desse domínio.
// O app abre https://claude.ai/#nexus-focus no navegador padrão. Se já houver uma aba do Claude,
// ela vem para a frente e a aba auxiliar é fechada. Sem esta extensão, o endereço só abre o Claude.
const MARK = '#nexus-focus';
const CLAUDE = 'https://claude.ai/*';
const isMark = (url) => typeof url === 'string' && url.startsWith('https://claude.ai/') && url.endsWith(MARK);

async function existing(exceptId) {
  const tabs = await chrome.tabs.query({ url: CLAUDE });
  return tabs.filter((t) => t.id !== exceptId && !isMark(t.url) && !isMark(t.pendingUrl)).sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))[0];
}
async function focus(tab) {
  await chrome.tabs.update(tab.id, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
}
const handled = new Set();
chrome.tabs.onUpdated.addListener(async (id, info, tab) => {
  if (!isMark(info.url ?? tab.url) || handled.has(id)) return;
  handled.add(id);
  const target = await existing(id);
  if (!target) return;
  await focus(target);
  await chrome.tabs.remove(id).catch(() => {});
});
chrome.tabs.onRemoved.addListener((id) => handled.delete(id));
chrome.action.onClicked.addListener(async () => {
  const t = await existing(-1);
  if (t) await focus(t); else await chrome.tabs.create({ url: 'https://claude.ai/' });
});
