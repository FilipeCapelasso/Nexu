/**
 * Acha a aba do Claude já aberta. Um PowerShell fica pronto em segundo plano, porque abrir um a cada clique levava segundos.
 * Ele roda um script fixo e só aceita "procura", "acha <alvo>" e "escolhe <número>"; nada do que chega aqui vira código.
 */
import type { ChildProcess } from 'node:child_process';

export type TabTarget = 'tab' | 'chat' | 'code';
interface Answer { n: number; found?: boolean; index?: number; hwnd?: number; tabs?: number; ok?: boolean }
export interface TabHit { hwnd: number; select: () => Promise<boolean> }
export interface TabSearch { hit: TabHit | null; /** Quantas abas foram vistas; null quando não deu tempo ou o ajudante não abriu. */ tabs: number | null }

/** Lê só a moldura do navegador pela acessibilidade do Windows: o conteúdo das páginas (Document) fica de fora. */
export const TAB_SCRIPT = `$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $ProgressPreference='SilentlyContinue'
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$A=[Windows.Automation.AutomationElement]; $T=[Windows.Automation.ControlType]; $kids=[Windows.Automation.TreeScope]::Children
$frame=New-Object Windows.Automation.AndCondition([Windows.Automation.Automation]::ControlViewCondition,(New-Object Windows.Automation.NotCondition((New-Object Windows.Automation.PropertyCondition($A::ControlTypeProperty,$T::Document)))))
# Nome e tipo vêm junto com cada lista de filhos: uma ida ao navegador por nível, em vez de quatro por item.
$cr=New-Object Windows.Automation.CacheRequest; foreach($p in $A::NameProperty,$A::ControlTypeProperty,$A::ProcessIdProperty,$A::NativeWindowHandleProperty){ $cr.Add($p) }
$tabs=New-Object Collections.ArrayList
$end='( ?[-\\u2013\\u2014].*([MGK]B|gru?po?|inativ|suspens|sleeping).*)?$'; $code='(^|[-\\u2013\\u2014|\\u00b7] ?)Claude Code'+$end; $chat='(^|[-\\u2013\\u2014|\\u00b7] ?)Claude'+$end
function Look {
  $tabs.Clear(); $ids=@{}; Get-Process chrome,msedge,brave,opera,vivaldi,firefox -ErrorAction SilentlyContinue | ForEach-Object { $ids[$_.Id]=1 }; if(!$ids.Count){ return }
  $clock=[Diagnostics.Stopwatch]::StartNew(); $cr.Push()
  try { foreach($top in $A::RootElement.FindAll($kids,$frame)){ try { if(!$ids.ContainsKey($top.Cached.ProcessId)){ continue }
    $h=$top.Cached.NativeWindowHandle; $q=New-Object Collections.Queue; $q.Enqueue(@($top,0)); $seen=0
    while($q.Count -and $clock.ElapsedMilliseconds -lt 4000 -and $seen -lt 900){ $e,$d=$q.Dequeue()
      try { foreach($c in $e.FindAll($kids,$frame)){ $seen++
        if($c.Cached.ControlType -eq $T::TabItem){ [void]$tabs.Add(@($c,$h,$c.Cached.Name)) } elseif($d -lt 14){ $q.Enqueue(@($c,($d+1))) } } } catch {} } } catch {} } }
  finally { $cr.Pop() }
}
function Match($target) {
  $order=switch($target){ 'code' {,$code} 'chat' {,$chat} default {$chat,$code} }
  foreach($re in $order){ for($i=0;$i -lt $tabs.Count;$i++){ if($tabs[$i][2] -match $re){ try { if($tabs[$i][0].Current.Name -match $re){ return $i } } catch {} } } }
  return -1
}
function Say($o){ [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress)); [Console]::Out.Flush() }
Say @{n=0}
while($null -ne ($line=[Console]::In.ReadLine())){
  $n,$what,$arg=$line.Split(' '); $n=[int]$n
  try { switch($what){
    'procura' { Look; Say @{n=$n;tabs=$tabs.Count} }
    'acha' { $i=Match $arg; if($i -lt 0){ Look; $i=Match $arg }; if($i -ge 0){ Say @{n=$n;found=$true;index=$i;hwnd=$tabs[$i][1];tabs=$tabs.Count} } else { Say @{n=$n;found=$false;tabs=$tabs.Count} } }
    'escolhe' { $p=$null; $t=$tabs[[int]$arg][0]
      if($t.TryGetCurrentPattern([Windows.Automation.SelectionItemPattern]::Pattern,[ref]$p)){ $p.Select(); Say @{n=$n;ok=$true} } elseif($t.TryGetCurrentPattern([Windows.Automation.InvokePattern]::Pattern,[ref]$p)){ $p.Invoke(); Say @{n=$n;ok=$true} } else { Say @{n=$n;ok=$false} } }
    default { Say @{n=$n} } } } catch { Say @{n=$n} }
}`;

export class Tabs {
  private proc: ChildProcess | null = null; private ready = false; private n = 0; private wait = new Map<number, (a: Answer | null) => void>(); private starts = 0; private looked = 0; private looking = false;
  constructor(private d: { open: () => ChildProcess; warn: (s: string) => void; /** Quanto um clique espera antes de abrir uma aba nova. */ patience?: number; /** O mesmo, com o ajudante ainda abrindo. */ cold?: number }) {}
  /** Deixa o ajudante aberto. Se ele cai sempre (bloqueado por antivírus ou política), para de insistir. */
  warm() {
    if (this.proc || this.starts >= 4) return; this.starts++; let c: ChildProcess; try { c = this.d.open(); } catch (e) { this.d.warn('Ajudante das abas: ' + String(e)); return; }
    this.proc = c; let buf = '', err = '';
    c.stdout!.setEncoding('utf8').on('data', (s: string) => { buf += s; const l = buf.split(/\r?\n/); buf = l.pop()!.slice(-10_000); for (const x of l) { let a: Answer; try { a = JSON.parse(x); } catch { continue; } if (a.n === 0) { this.ready = true; this.look(); } this.wait.get(a.n)?.(a); } });
    c.stderr?.setEncoding('utf8').on('data', (s: string) => { if (err.length < 1000) err += s; }); c.stdin!.on('error', () => {});
    const end = () => { if (this.proc !== c) return; this.proc = null; this.ready = false; this.looking = false; this.d.warn('O ajudante das abas fechou. ' + err.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 200)); for (const f of [...this.wait.values()]) f(null); };
    c.once('error', end); c.once('close', end);
  }
  private send(text: string, ms: number): Promise<Answer | null> {
    const n = ++this.n; return new Promise((ok) => { const done = (a: Answer | null) => { clearTimeout(t); this.wait.delete(n); ok(a); }, t = setTimeout(() => done(null), ms); this.wait.set(n, done); try { this.proc!.stdin!.write(`${n} ${text}\n`); } catch { done(null); } });
  }
  /** O cursor chegou no avatar: procura antes do clique. */
  look() { this.warm(); if (!this.ready || this.looking || Date.now() - this.looked < 3000) return; this.looking = true; void this.send('procura', 10_000).then(() => { this.looking = false; this.looked = Date.now(); }); }
  async find(target: TabTarget): Promise<TabSearch> {
    this.warm(); if (!this.proc) return { hit: null, tabs: null }; const a = await this.send(`acha ${target}`, this.ready ? this.d.patience ?? 900 : this.d.cold ?? 2500); if (!a) return { hit: null, tabs: null };
    this.looked = Date.now(); this.starts = 1; if (!a.found || !a.hwnd || a.index === undefined) return { hit: null, tabs: a.tabs ?? null };
    // Achar e escolher são passos separados: uma resposta atrasada não pode trocar a aba de quem já seguiu adiante.
    return { tabs: a.tabs ?? null, hit: { hwnd: a.hwnd, select: async () => (await this.send(`escolhe ${a.index}`, 1000))?.ok === true } };
  }
  stop() { const c = this.proc; this.proc = null; this.ready = false; for (const f of [...this.wait.values()]) f(null); if (!c) return; try { c.stdin!.end(); } catch { /* já fechou */ } c.kill(); }
}
