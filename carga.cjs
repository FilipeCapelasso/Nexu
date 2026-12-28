const { spawn, spawnSync } = require('child_process'); const b = Array.from({ length: 10 }, () => spawn(process.execPath, ['-e', 'for(;;);'])); let ok = 0;
for (let i = 0; i < 2; i++) { const r = spawnSync('npx playwright test orders --reporter=line -g "ativar|guarda. trava"', { shell: true, encoding: 'utf8', timeout: 120000 }); const o = r.stdout ?? ''; console.log(o.split('\n').filter((l) => /Error:|Expected|Received:|WARN|ERROR|^\{|passed|failed|Guarda|abriu/.test(l)).join('\n')); if (r.status === 0) ok++; }
console.log('CARGA passou', ok, 'de 2'); b.forEach((x) => x.kill());
