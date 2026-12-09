/* Elo Escolar · base: acesso ao Excel, datas, números e interface */
'use strict';

/* ---------- Excel ---------- */
const XL = {
  /* lê vários intervalos numa única ida ao Excel: pedidos = [[aba, endereço], ...] */
  async read(pedidos) {
    return Excel.run(async (ctx) => {
      const rs = pedidos.map(([aba, end]) => {
        const r = ctx.workbook.worksheets.getItem(aba).getRange(end);
        r.load('values');
        return r;
      });
      await ctx.sync();
      return rs.map((r) => r.values);
    });
  },
  async one(aba, end) { return (await XL.read([[aba, end]]))[0]; },
  /* grava vários intervalos de uma vez: escritas = [[aba, endereço, valores2D], ...] */
  async write(escritas) {
    return Excel.run(async (ctx) => {
      escritas.forEach(([aba, end, vals]) => {
        ctx.workbook.worksheets.getItem(aba).getRange(end).values = vals;
      });
      await ctx.sync();
    });
  },
  async sheetNames() {
    return Excel.run(async (ctx) => {
      const ws = ctx.workbook.worksheets;
      ws.load('items/name');
      await ctx.sync();
      return ws.items.map((w) => w.name);
    });
  },
  async activate(aba) {
    return Excel.run(async (ctx) => {
      ctx.workbook.worksheets.getItem(aba).activate();
      await ctx.sync();
    });
  },
};

/* ---------- colunas ---------- */
function col(n) { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }

/* ---------- datas (número de série do Excel <-> dd/mm/aaaa) ---------- */
const DIA = 86400000, BASE = Date.UTC(1899, 11, 30);
function serialDe(d, m, a) { return Math.round((Date.UTC(a, m - 1, d) - BASE) / DIA); }
function hojeSerial() { const h = new Date(); return serialDe(h.getDate(), h.getMonth() + 1, h.getFullYear()); }
function dataTxt(s) {
  if (typeof s !== 'number' || !isFinite(s) || s <= 0) return '';
  const d = new Date(BASE + Math.round(s) * DIA);
  const p = (x) => String(x).padStart(2, '0');
  return p(d.getUTCDate()) + '/' + p(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear();
}
function dataCurta(s) { return dataTxt(s).slice(0, 5); }
/* aceita dd/mm/aaaa (ou dd/mm/aa); devolve série ou null */
function lerData(txt) {
  const m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\s*$/.exec(String(txt || ''));
  if (!m) return null;
  let d = +m[1], mes = +m[2], a = +m[3]; if (a < 100) a += 2000;
  const s = serialDe(d, mes, a);
  return dataTxt(s) === String(d).padStart(2, '0') + '/' + String(mes).padStart(2, '0') + '/' + a ? s : null;
}

/* ---------- números com vírgula ---------- */
function lerNum(txt) {
  const t = String(txt == null ? '' : txt).trim().replace(',', '.');
  if (t === '') return null;
  if (!/^-?\d+(\.\d+)?$/.test(t)) return NaN;
  return parseFloat(t);
}
function fmt(n, casas) { if (typeof n !== 'number' || !isFinite(n)) return ''; return n.toFixed(casas == null ? 1 : casas).replace('.', ','); }
function numTxt(v) { return typeof v === 'number' ? fmt(v, Number.isInteger(v * 10) ? 1 : 2) : (v == null ? '' : String(v)); }
function pct(v) { return typeof v === 'number' ? Math.round(v * 100) + '%' : '—'; }

/* ---------- construção de interface (sempre textContent: nada de HTML vindo da planilha) ---------- */
function h(tag, props, ...filhos) {
  const e = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat()) { if (f == null || f === false) continue; e.append(f.nodeType ? f : document.createTextNode(String(f))); }
  return e;
}
function aviso(alvo, texto, erro) {
  alvo.replaceChildren(texto ? h('div', { class: 'msg' + (erro ? ' err' : ''), role: erro ? 'alert' : 'status', text: texto }) : '');
}
function selectDe(opcoes, valor, onchange, rotulo) {
  const s = h('select', { 'aria-label': rotulo, onchange: (e) => onchange(e.target.value) },
    opcoes.map((o) => h('option', { value: o.v, disabled: o.disabled || null, text: o.label })));
  s.value = valor;
  return s;
}
function erroExcel(e) {
  const t = String((e && (e.message || e.code)) || e);
  if (/protect|prote/i.test(t)) return 'O Excel recusou a gravação porque a célula está protegida. Avise a gestão.';
  if (/ItemNotFound|não encontr/i.test(t)) return 'Não encontrei uma aba esperada neste arquivo. Ele pode ter sido renomeado ou alterado.';
  return 'Não foi possível concluir: ' + t;
}

/* ---------- arquivos e telas ---------- */
const ARQ = {
  diario: { nome: 'Diário de Classe', abas: ['NOTAS', 'FREQ 1º TRI', 'ALUNOS', 'CONFIGURAÇÃO'] },
  gestao: { nome: 'DASHBOARD GERAL - Gestão', abas: ['CADASTRO', 'POR DISCIPLINA'] },
  ata: { nome: 'ATA - BOLETINS', abas: ['ATA FINAL', 'ATA 1º TRIMESTRE'] },
};
const TELAS = [
  { id: 'inicio', label: 'Início', grupo: 'Professor', arq: 'diario' },
  { id: 'chamada', label: 'Chamada', grupo: 'Professor', arq: 'diario' },
  { id: 'notas', label: 'Notas', grupo: 'Professor', arq: 'diario' },
  { id: 'conteudo', label: 'Conteúdo', grupo: 'Professor', arq: 'diario' },
  { id: 'ocorrencias', label: 'Ocorrências', grupo: 'Professor', arq: 'diario' },
  { id: 'trabalhos', label: 'Trabalhos', grupo: 'Professor', arq: 'diario' },
  { id: 'alunos', label: 'Alunos', grupo: 'Coordenação e secretaria', arq: 'gestao' },
  { id: 'conselho', label: 'Conselho de classe', grupo: 'Coordenação e secretaria', arq: 'ata' },
  { id: 'boletins', label: 'Boletins', grupo: 'Coordenação e secretaria', arq: 'ata' },
  { id: 'relatorios', label: 'Relatórios', grupo: 'Coordenação e secretaria', arq: 'gestao' },
];
const APP = { arq: null, tela: null, render: {} };

async function detectar() {
  const nomes = await XL.sheetNames();
  for (const [k, a] of Object.entries(ARQ)) if (a.abas.every((n) => nomes.includes(n))) return k;
  return null;
}

function montarMenu() {
  const sel = document.getElementById('menu');
  sel.replaceChildren();
  ['Professor', 'Coordenação e secretaria'].forEach((g) => {
    const og = h('optgroup', { label: g });
    TELAS.filter((t) => t.grupo === g).forEach((t) => {
      const ok = t.arq === APP.arq;
      og.append(h('option', { value: t.id, disabled: !ok || null, text: ok ? t.label : t.label + ' · abra ' + ARQ[t.arq].nome }));
    });
    sel.append(og);
  });
  sel.onchange = () => abrir(sel.value);
}

async function abrir(id) {
  APP.tela = id;
  document.getElementById('menu').value = id;
  const main = document.getElementById('tela');
  main.replaceChildren(h('p', { class: 'muted', text: 'Carregando…' }));
  try { await APP.render[id](main); }
  catch (e) { main.replaceChildren(h('div', { class: 'msg err', role: 'alert', text: erroExcel(e) })); }
}

// Marca o arquivo para abrir o painel sozinho nas próximas vezes.
function autoAbrir() {
  try {
    const st = Office.context.document.settings;
    if (st.get('Office.AutoShowTaskpaneWithDocument') !== true) {
      st.set('Office.AutoShowTaskpaneWithDocument', true);
      st.saveAsync(function () {});
    }
  } catch (e) { /* recurso indisponível nesta versão do Excel */ }
}

async function iniciar() {
  const ctx = document.getElementById('ctx');
  try { APP.arq = await detectar(); }
  catch (e) { ctx.textContent = erroExcel(e); return; }
  montarMenu();
  if (!APP.arq) {
    ctx.textContent = 'Este arquivo não é do sistema.';
    document.getElementById('tela').replaceChildren(h('div', { class: 'card' },
      h('h2', { text: 'Abra um arquivo do sistema' }),
      h('p', { class: 'muted', text: 'O Elo Escolar funciona sobre os diários de classe, o DASHBOARD GERAL - Gestão e a ATA - BOLETINS. Abra um deles e clique no botão Elo Escolar de novo.' })));
    return;
  }
  ctx.textContent = 'Arquivo: ' + ARQ[APP.arq].nome;
  autoAbrir();
  document.getElementById('atualizar').onclick = () => abrir(APP.tela);
  abrir(TELAS.find((t) => t.arq === APP.arq).id);
}
