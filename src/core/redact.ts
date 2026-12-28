const RULES: [RegExp, string][] = [
  [/\bsk-ant-[A-Za-z0-9_-]{6,}/g, '[chave removida]'],
  [/\b(?:sk|pk|rk|ghp|gho|ghs|github_pat|xox[abpr])[-_][A-Za-z0-9_-]{10,}/g, '[chave removida]'],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/g, '[token removido]'],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, '$1 [removido]'],
  [/("?(?:password|senha|passwd|secret|segredo|token|api[_-]?key|authorization|cookie)"?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;}]+)/gi, '$1[removido]'],
  [/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[e-mail removido]'],
  [/([A-Za-z]:\\Users\\)[^\\\s"]+/gi, '$1[usuário]'],
  [/(\/home\/)[^/\s"]+/g, '$1[usuário]'],
];
export function redact(text: string): string {
  let out = text;
  for (const [re, sub] of RULES) out = out.replace(re, sub);
  return out;
}
