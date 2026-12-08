/* Elo Escolar · telas do professor (arquivo de diário de classe) */
'use strict';

async function ctxDiario() {
  const [cfg, lim, tri, al] = await XL.read([
    ['CONFIGURAÇÃO', 'C5:C10'], ['CONFIGURAÇÃO', 'C13:C16'], ['CONFIGURAÇÃO', 'C20:E22'], ['ALUNOS', 'B4:F28']]);
  const n = (v, pad) => (typeof v === 'number' ? v : pad);
  return {
    disc: String(cfg[0][0] || ''), prof: String(cfg[1][0] || ''), turma: String(cfg[2][0] || ''),
    media: n(cfg[4][0], 6), freqMin: n(cfg[5][0], 0.75),
    lim: { A1: n(lim[0][0], 2.5), T: n(lim[1][0], 1.5), P: n(lim[2][0], 1), A2: n(lim[3][0], 5) },
    tri: tri.map((r) => ({ ini: r[0], fim: r[1], prev: r[2] })),
    alunos: al.map((r, i) => ({
      i, num: r[0], nome: String(r[1] || '').trim(), sit: String(r[2] || '').trim().toUpperCase(),
      desde: lerData(r[3]), incl: typeof r[4] === 'number' && r[4] > 0 ? r[4] : null })),
  };
}
function triDe(D, s) { const k = D.tri.findIndex((t) => typeof t.ini === 'number' && s >= t.ini && s <= t.fim); return k < 0 ? null : k + 1; }
/* motivo pelo qual o aluno não participa da aula da data d (ou null se participa) */
function bloqueio(a, d) {
  if (!a.nome) return 'vazio';
  if (a.sit === 'T' || a.sit === 'I') {
    const w = a.sit === 'T' ? 'Transferido' : 'Inativo';
    if (!a.desde) return w + ' (data não informada no cadastro)';
    if (d == null || d >= a.desde) return (a.sit === 'T' ? 'Transferido em ' : 'Inativo desde ') + dataTxt(a.desde);
    return null;
  }
  if (a.incl && d != null && d < a.incl) return 'Incluído em ' + dataTxt(a.incl) + ' · ainda não estava na turma';
  return null;
}
function situacaoTxt(a) {
  if (a.sit === 'T') return 'Transferido' + (a.desde ? ' em ' + dataTxt(a.desde) : '');
  if (a.sit === 'I') return 'Inativo' + (a.desde ? ' desde ' + dataTxt(a.desde) : '');
  return a.incl ? 'Incluído em ' + dataTxt(a.incl) : '';
}
function seletorTri(atual, onchange, comFinal) {
  const ops = [1, 2, 3].map((t) => ({ v: String(t), label: t + 'º trimestre' }));
  if (comFinal) ops.push({ v: 'F', label: 'Resultado final' });
  return selectDe(ops, String(atual), onchange, 'Trimestre');
}

/* ================= INÍCIO ================= */
APP.render.inicio = async (main) => {
  const D = await ctxDiario();
  const [p1, p2] = await XL.read([['PAINEL', 'C7:L7'], ['PAINEL', 'C11:L11']]);
  const v = (r, k) => r[0][k];
  const ativos = D.alunos.filter((a) => a.nome && a.sit === 'A').length;
  const m = (rot, val) => h('div', { class: 'metric' }, h('div', { class: 'muted', text: rot }), h('div', { class: 'v', text: val }));
  main.replaceChildren(
    h('div', null, h('h2', { text: D.disc + ' · ' + D.turma }), h('p', { class: 'muted', text: (D.prof ? 'Professor(a): ' + D.prof + ' · ' : '') + ativos + ' alunos ativos' })),
    h('div', { class: 'grid2' },
      m('Média atual da turma', typeof v(p1, 0) === 'number' ? fmt(v(p1, 0)) : '—'),
      m('Alunos abaixo da média', String(v(p1, 3) ?? '—')),
      m('Frequência média no ano', pct(v(p1, 6))),
      m('Frequência baixa', String(v(p1, 9) ?? '—')),
      m('Aulas dadas / previstas', String(v(p2, 0) ?? '—')),
      m('Aulas com conteúdo', String(v(p2, 3) ?? '—'))),
    h('div', { class: 'card' }, h('h3', { text: 'Atalhos' }),
      h('div', { class: 'row' },
        h('button', { class: 'primary', onclick: () => abrir('chamada'), text: 'Fazer chamada' }),
        h('button', { onclick: () => abrir('notas'), text: 'Lançar notas' }),
        h('button', { onclick: () => abrir('conteudo'), text: 'Registrar conteúdo' }))),
    D.prof ? '' : h('div', { class: 'msg err', text: 'O nome do(a) professor(a) não está preenchido na aba CONFIGURAÇÃO.' }));
};

/* ================= CHAMADA ================= */
APP.render.chamada = async (main) => {
  const st = { tri: null, aula: null, data: '', marks: [], msg: '', err: false };
  let D, datas, marcas, resumo;
  async function carregar(manterAula) {
    D = D || await ctxDiario();
    if (st.tri == null) st.tri = triDe(D, hojeSerial()) || 1;
    const aba = 'FREQ ' + st.tri + 'º TRI';
    [datas, marcas, resumo] = await XL.read([[aba, 'E4:CP4'], [aba, 'E5:CP29'], [aba, 'C5:D29']]);
    datas = datas[0];
    if (!manterAula) {
      const hoje = hojeSerial();
      const k = datas.findIndex((x) => x === hoje);
      st.aula = k >= 0 ? k : 'nova';
      const t = D.tri[st.tri - 1];
      st.data = dataTxt(hoje >= t.ini && hoje <= t.fim ? hoje : t.ini);
    }
    st.marks = marcas.map((r) => (st.aula === 'nova' ? '' : String(r[st.aula] || '').toUpperCase()));
    desenhar();
  }
  function dataAula() { return st.aula === 'nova' ? lerData(st.data) : datas[st.aula]; }
  function desenhar() {
    const d = dataAula();
    const aulas = datas.map((x, k) => ({ x, k })).filter((o) => typeof o.x === 'number' && o.x > 0);
    const ops = aulas.map((o) => ({ v: String(o.k), label: 'Aula ' + (o.k + 1) + ' · ' + dataTxt(o.x) })).concat([{ v: 'nova', label: 'Nova aula…' }]);
    const lista = h('div', { class: 'list' });
    let pend = 0;
    D.alunos.forEach((a, r) => {
      if (!a.nome) return;
      const b = bloqueio(a, d);
      const res = resumo[r] || [];
      const fr = res[1];
      const info = h('span', { class: typeof fr === 'number' && fr < D.freqMin ? 'low' : 'muted', text: (res[0] ?? 0) + ' falta(s) · ' + pct(fr) });
      if (b) { lista.append(h('div', { class: 'item blocked' }, h('div', { class: 'name', text: a.num + '. ' + a.nome }), h('div', { class: 'muted', text: b + ' · não conta nesta aula' }))); return; }
      const m = st.marks[r];
      if (!m) pend++;
      const bt = (v, rot, cls) => h('button', { class: cls + ' small', 'aria-pressed': m === v ? 'true' : 'false',
        onclick: () => { st.marks[r] = v; st.msg = ''; desenhar(); }, text: rot });
      lista.append(h('div', { class: 'item' },
        h('div', { class: 'row between' }, h('div', null, h('div', { class: 'name', text: a.num + '. ' + a.nome }), situacaoTxt(a) ? h('div', { class: 'muted', text: situacaoTxt(a) }) : ''), info),
        h('div', { class: 'row' }, bt('C', 'Presente', 'c'), bt('F', 'Falta', 'f'))));
    });
    const msg = h('div');
    if (st.msg) aviso(msg, st.msg, st.err);
    main.replaceChildren(
      h('div', null, h('h2', { text: 'Chamada · ' + D.turma }), h('p', { class: 'muted', text: D.disc })),
      h('div', { class: 'card' }, h('div', { class: 'grid2' },
        h('label', null, 'Trimestre', seletorTri(st.tri, (v) => { st.tri = +v; st.msg = ''; carregar(false); })),
        h('label', null, 'Aula', selectDe(ops, String(st.aula), (v) => { st.aula = v === 'nova' ? 'nova' : +v; st.msg = ''; st.marks = marcas.map((r) => (st.aula === 'nova' ? '' : String(r[st.aula] || '').toUpperCase())); desenhar(); }, 'Aula'))),
        st.aula === 'nova' ? h('label', { style: 'margin-top:8px' }, 'Data da nova aula', h('input', { value: st.data, placeholder: 'dd/mm/aaaa', onchange: (e) => { st.data = e.target.value; desenhar(); } })) : ''),
      h('div', { class: 'card' }, lista),
      h('div', { class: 'row between' }, h('span', { class: 'muted', text: pend ? pend + ' aluno(s) sem marcação' : 'Todos marcados' }),
        h('div', { class: 'row' },
          h('button', { onclick: () => { D.alunos.forEach((a, r) => { if (a.nome && !bloqueio(a, d) && !st.marks[r]) st.marks[r] = 'C'; }); desenhar(); }, text: 'Todos presentes' }),
          h('button', { class: 'primary', onclick: salvar, text: 'Salvar chamada' }))),
      msg);
  }
  async function salvar() {
    const d = dataAula(), t = D.tri[st.tri - 1];
    const erro = (txt) => { st.msg = txt; st.err = true; desenhar(); };
    if (d == null) return erro('Digite a data da aula no formato dd/mm/aaaa.');
    if (d < t.ini || d > t.fim) return erro('A data ' + dataTxt(d) + ' está fora do ' + st.tri + 'º trimestre (' + dataTxt(t.ini) + ' a ' + dataTxt(t.fim) + ').');
    const pend = D.alunos.filter((a, r) => a.nome && !bloqueio(a, d) && !st.marks[r]).length;
    if (pend) return erro('Marque presença ou falta para todos: faltam ' + pend + ' aluno(s).');
    let k = st.aula;
    if (k === 'nova') { k = datas.findIndex((x) => !(typeof x === 'number' && x > 0)); if (k < 0) return erro('Este trimestre já tem 90 aulas lançadas.'); }
    const L = col(5 + k), aba = 'FREQ ' + st.tri + 'º TRI';
    const vals = D.alunos.map((a, r) => [(!a.nome || bloqueio(a, d)) ? (st.aula === 'nova' ? '' : marcas[r][k]) : st.marks[r]]);
    const esc = [[aba, L + '5:' + L + '29', vals]];
    if (st.aula === 'nova') esc.unshift([aba, L + '4', [[d]]]);
    try { await XL.write(esc); } catch (e) { return erro(erroExcel(e)); }
    st.aula = k; st.msg = 'Chamada de ' + dataTxt(d) + ' salva (aula ' + (k + 1) + ').'; st.err = false;
    await carregar(true);
  }
  await carregar(false);
};

/* ================= NOTAS ================= */
const NOTA_TRI = { 1: { c: 4, nota: 9, falt: 10 }, 2: { c: 12, nota: 17, falt: 18 }, 3: { c: 20, nota: 25, falt: 26 } };
function mround5(x) { return Math.round(x * 2) / 2; }
APP.render.notas = async (main) => {
  const st = { tri: null, inp: [], msg: '', err: false, errs: {} };
  let D, linhas;
  const idx = (c) => c - 2; /* coluna da planilha -> índice dentro de B:AH */
  async function carregar() {
    D = D || await ctxDiario();
    if (st.tri == null) st.tri = triDe(D, hojeSerial()) || 1;
    linhas = await XL.one('NOTAS', 'B12:AH36');
    if (st.tri === 'F') st.inp = linhas.map((r) => [numTxt(r[idx(31)])]);
    else { const c = NOTA_TRI[st.tri].c; st.inp = linhas.map((r) => [0, 1, 2, 3, 4].map((j) => numTxt(r[idx(c + j)]))); }
    st.errs = {};
    desenhar();
  }
  function limites(r) {
    const a1 = lerNum(st.inp[r][0]);
    return [['A1', D.lim.A1], ['T', D.lim.T], ['P', D.lim.P], ['A2', a1 === 0 ? 7.5 : D.lim.A2], ['Rec.', 10]];
  }
  function validar(r) {
    if (st.tri === 'F') { const x = lerNum(st.inp[r][0]); return x !== null && (isNaN(x) || x < 0 || x > 10) ? ['Rec. final vai de 0 a 10'] : []; }
    const lim = limites(r), e = [];
    st.inp[r].forEach((t, j) => { const x = lerNum(t); if (x === null) return; if (isNaN(x)) e.push(lim[j][0] + ': use só números, como 1,5'); else if (x < 0 || x > lim[j][1]) e.push(lim[j][0] + ' vai de 0 a ' + fmt(lim[j][1]) + (j === 3 && lim[j][1] === D.lim.A2 ? ' (até 7,5 só quando A1 = 0)' : '')); });
    return e;
  }
  function previa(r) {
    const n = st.inp[r].map(lerNum);
    if (n.every((x) => x === null) || n.some((x) => x !== null && isNaN(x))) return null;
    return mround5(Math.max((n[0] || 0) + (n[1] || 0) + (n[2] || 0) + (n[3] || 0), n[4] || 0));
  }
  function desenhar() {
    const lista = h('div', { class: 'list' });
    D.alunos.forEach((a, r) => {
      if (!a.nome) return;
      const sit = situacaoTxt(a);
      const cab = h('div', { class: 'row between' }, h('div', null, h('div', { class: 'name', text: a.num + '. ' + a.nome }), sit ? h('div', { class: 'muted', text: sit }) : ''));
      let corpo;
      if (st.tri === 'F') {
        const L = linhas[r];
        const mf = L[idx(32)];
        cab.append(h('span', { class: typeof mf === 'number' && mf < D.media ? 'low' : 'name', text: 'Média final ' + numTxt(mf) }));
        corpo = h('div', null,
          h('p', { class: 'muted', text: '1º ' + numTxt(L[idx(28)]) + ' · 2º ' + numTxt(L[idx(29)]) + ' · 3º ' + numTxt(L[idx(30)]) + ' · faltas no ano ' + (L[idx(33)] ?? 0) + ' · ' + String(L[idx(34)] || '') }),
          h('label', { style: 'margin-top:6px' }, 'Recuperação final', h('input', { value: st.inp[r][0], inputmode: 'decimal', 'aria-label': 'Recuperação final de ' + a.nome, oninput: (e) => { st.inp[r][0] = e.target.value; } })));
      } else {
        const lim = limites(r), p = previa(r), L = linhas[r], c = NOTA_TRI[st.tri];
        cab.append(h('span', { class: p != null && p < D.media ? 'low' : 'name', text: 'Nota ' + (p == null ? '—' : fmt(p)) }));
        const cel = h('div', { class: 'notes' });
        ['A1', 'T', 'P', 'A2', 'Rec.'].forEach((rot, j) => cel.append(h('span', { text: rot + ' ≤ ' + fmt(lim[j][1]) })));
        ['A1', 'T', 'P', 'A2', 'Rec.'].forEach((rot, j) => cel.append(h('input', { value: st.inp[r][j], inputmode: 'decimal', 'aria-label': rot + ' de ' + a.nome,
          onchange: (e) => { st.inp[r][j] = e.target.value; st.errs[r] = validar(r); st.msg = ''; desenhar(); } })));
        corpo = h('div', null, cel, h('p', { class: 'muted', style: 'margin-top:4px', text: 'Faltas no trimestre: ' + (L[idx(c.falt)] ?? 0) }));
      }
      const e = st.errs[r] || [];
      lista.append(h('div', { class: 'item' + (a.sit === 'T' || a.sit === 'I' ? ' blocked' : '') }, cab, corpo, e.length ? h('div', { class: 'low', role: 'alert', text: e.join(' · ') }) : ''));
    });
    const msg = h('div'); if (st.msg) aviso(msg, st.msg, st.err);
    main.replaceChildren(
      h('div', null, h('h2', { text: 'Notas · ' + D.turma }), h('p', { class: 'muted', text: D.disc + ' · média ' + fmt(D.media) + ' · nota = A1 + T + P + A2, ou Rec. se for maior, arredondada para 0,5' })),
      h('div', { class: 'card' }, h('label', null, 'Período', seletorTri(st.tri, (v) => { st.tri = v === 'F' ? 'F' : +v; st.msg = ''; carregar(); }, true))),
      h('div', { class: 'card' }, lista),
      h('div', { class: 'row between' }, h('span'), h('button', { class: 'primary', onclick: salvar, text: 'Salvar notas' })), msg);
  }
  async function salvar() {
    st.errs = {}; let tot = 0;
    D.alunos.forEach((a, r) => { if (a.nome) { const e = validar(r); if (e.length) { st.errs[r] = e; tot++; } } });
    if (tot) { st.msg = 'Corrija os campos em vermelho (' + tot + ' aluno(s)) antes de salvar.'; st.err = true; return desenhar(); }
    let end, vals;
    if (st.tri === 'F') { end = 'AE12:AE36'; vals = D.alunos.map((a, r) => [a.nome ? (lerNum(st.inp[r][0]) ?? '') : linhas[r][idx(31)]]); }
    else {
      const c = NOTA_TRI[st.tri].c; end = col(c) + '12:' + col(c + 4) + '36';
      vals = D.alunos.map((a, r) => (a.nome ? st.inp[r].map((t) => lerNum(t) ?? '') : [0, 1, 2, 3, 4].map((j) => linhas[r][idx(c + j)])));
    }
    try { await XL.write([['NOTAS', end, vals]]); } catch (e) { st.msg = erroExcel(e); st.err = true; return desenhar(); }
    await carregar(); st.msg = st.tri === 'F' ? 'Recuperações finais salvas.' : 'Notas do ' + st.tri + 'º trimestre salvas.'; st.err = false; desenhar();
  }
  await carregar();
};

/* ================= CONTEÚDO ================= */
APP.render.conteudo = async (main) => {
  const st = { data: dataTxt(hojeSerial()), aulas: '1', texto: '', msg: '', err: false, apagar: null, completar: {} };
  let D, L;
  async function carregar() { D = D || await ctxDiario(); L = await XL.one('CONTEÚDO', 'B5:E304'); desenhar(); }
  function desenhar() {
    const itens = L.map((r, k) => ({ r, k })).filter((o) => o.r[0] !== '' || o.r[3] !== '').sort((a, b) => (b.r[0] || 0) - (a.r[0] || 0));
    const comTxt = itens.filter((o) => String(o.r[3]).trim()).length;
    const lista = h('div', { class: 'list' });
    itens.forEach(({ r, k }) => {
      const linha = 5 + k, temTxt = String(r[3]).trim() !== '';
      lista.append(h('div', { class: 'item' },
        h('div', { class: 'row between' }, h('span', { class: 'name', text: (dataTxt(r[0]) || 'sem data') + ' · ' + (r[2] || 1) + ' aula(s)' }), h('span', { class: 'badge gray', text: String(r[1] || '') + ' tri' })),
        temTxt ? h('p', { text: String(r[3]) }) : h('div', null, h('p', { class: 'low', text: 'Conteúdo não registrado' }),
          h('textarea', { rows: 2, 'aria-label': 'Conteúdo da aula de ' + dataTxt(r[0]), oninput: (e) => { st.completar[k] = e.target.value; } }),
          h('button', { class: 'small', onclick: () => gravar([['CONTEÚDO', 'E' + linha, [[String(st.completar[k] || '').trim()]]]], 'Conteúdo registrado.'), text: 'Salvar conteúdo' })),
        st.apagar === k
          ? h('div', { class: 'row' }, h('span', { class: 'low', text: 'Apagar este registro?' }),
            h('button', { class: 'small', onclick: () => gravar([['CONTEÚDO', 'B' + linha, [['']]], ['CONTEÚDO', 'D' + linha + ':E' + linha, [['', '']]]], 'Registro apagado.'), text: 'Sim, apagar' }),
            h('button', { class: 'small', onclick: () => { st.apagar = null; desenhar(); }, text: 'Cancelar' }))
          : h('div', null, h('button', { class: 'small', onclick: () => { st.apagar = k; desenhar(); }, text: 'Apagar' }))));
    });
    const msg = h('div'); if (st.msg) aviso(msg, st.msg, st.err);
    main.replaceChildren(
      h('div', null, h('h2', { text: 'Conteúdo das aulas' }), h('p', { class: 'muted', text: D.disc + ' · ' + comTxt + ' de ' + itens.length + ' registros com conteúdo' })),
      h('div', { class: 'card' }, h('h3', { text: 'Registrar aula' }),
        h('div', { class: 'grid2' },
          h('label', null, 'Data', h('input', { value: st.data, placeholder: 'dd/mm/aaaa', oninput: (e) => { st.data = e.target.value; } })),
          h('label', null, 'Nº de aulas', selectDe([1, 2, 3, 4].map((x) => ({ v: String(x), label: String(x) })), st.aulas, (v) => { st.aulas = v; }, 'Número de aulas'))),
        h('label', { style: 'margin-top:8px' }, 'Conteúdo desenvolvido', h('textarea', { rows: 3, value: st.texto, oninput: (e) => { st.texto = e.target.value; } })),
        h('div', { style: 'margin-top:8px' }, h('button', { class: 'primary', onclick: adicionar, text: 'Registrar' }))),
      msg, h('div', { class: 'card' }, itens.length ? lista : h('p', { class: 'muted', text: 'Nenhuma aula registrada ainda.' })));
  }
  async function gravar(esc, ok) {
    try { await XL.write(esc); } catch (e) { st.msg = erroExcel(e); st.err = true; return desenhar(); }
    st.apagar = null; st.completar = {}; st.msg = ok; st.err = false; await carregar();
  }
  async function adicionar() {
    const d = lerData(st.data);
    if (d == null) { st.msg = 'Digite a data no formato dd/mm/aaaa.'; st.err = true; return desenhar(); }
    if (!triDe(D, d)) { st.msg = 'A data está fora dos trimestres do ano letivo (aba CONFIGURAÇÃO).'; st.err = true; return desenhar(); }
    if (!st.texto.trim()) { st.msg = 'Descreva o conteúdo desenvolvido.'; st.err = true; return desenhar(); }
    const k = L.findIndex((r) => r[0] === '' && r[2] === '' && String(r[3]).trim() === '');
    if (k < 0) { st.msg = 'Não há mais linhas livres na aba CONTEÚDO (limite de 300).'; st.err = true; return desenhar(); }
    const linha = 5 + k, txt = st.texto.trim(); st.texto = '';
    await gravar([['CONTEÚDO', 'B' + linha, [[d]]], ['CONTEÚDO', 'D' + linha + ':E' + linha, [[+st.aulas, txt]]]], 'Aula de ' + dataTxt(d) + ' registrada.');
  }
  await carregar();
};

/* ================= OCORRÊNCIAS ================= */
APP.render.ocorrencias = async (main) => {
  const st = { data: dataTxt(hojeSerial()), aluno: '', texto: '', msg: '', err: false };
  let D, L;
  async function carregar() { D = D || await ctxDiario(); L = await XL.one('OCORRÊNCIAS', 'B5:G204'); desenhar(); }
  function desenhar() {
    const nomes = D.alunos.filter((a) => a.nome && a.sit === 'A').map((a) => a.nome);
    const itens = L.map((r, k) => ({ r, k })).filter((o) => o.r[0] !== '' || String(o.r[2]).trim()).sort((a, b) => (b.r[0] || 0) - (a.r[0] || 0));
    const pend = itens.filter((o) => !(typeof o.r[4] === 'number' && o.r[4] > 0)).length;
    const lista = h('div', { class: 'list' });
    itens.forEach(({ r, k }) => {
      const ciente = typeof r[4] === 'number' && r[4] > 0;
      lista.append(h('div', { class: 'item' },
        h('div', { class: 'row between' }, h('span', { class: 'name', text: String(r[2] || '') }), h('span', { class: 'muted', text: dataTxt(r[0]) + ' · ' + String(r[1] || '') + ' tri' })),
        h('p', { text: String(r[3] || '') }),
        ciente ? h('span', { class: 'badge', text: 'Responsável ciente em ' + dataTxt(r[4]) })
          : h('div', null, h('button', { class: 'small', onclick: () => gravar([['OCORRÊNCIAS', 'F' + (5 + k), [[hojeSerial()]]]], 'Ciência registrada em ' + dataTxt(hojeSerial()) + '.'), text: 'Registrar ciência do responsável (hoje)' }))));
    });
    const msg = h('div'); if (st.msg) aviso(msg, st.msg, st.err);
    main.replaceChildren(
      h('div', null, h('h2', { text: 'Ocorrências' }), h('p', { class: 'muted', text: D.disc + ' · ' + itens.length + ' registradas · ' + pend + ' aguardando ciência' })),
      h('div', { class: 'card' }, h('h3', { text: 'Nova ocorrência' }),
        h('div', { class: 'grid2' },
          h('label', null, 'Data', h('input', { value: st.data, placeholder: 'dd/mm/aaaa', oninput: (e) => { st.data = e.target.value; } })),
          h('label', null, 'Aluno', selectDe([{ v: '', label: 'Escolha' }].concat(nomes.map((n) => ({ v: n, label: n }))), st.aluno, (v) => { st.aluno = v; }, 'Aluno'))),
        h('label', { style: 'margin-top:8px' }, 'Descrição', h('textarea', { rows: 3, value: st.texto, oninput: (e) => { st.texto = e.target.value; } })),
        h('div', { style: 'margin-top:8px' }, h('button', { class: 'primary', onclick: adicionar, text: 'Registrar ocorrência' }))),
      msg, h('div', { class: 'card' }, itens.length ? lista : h('p', { class: 'muted', text: 'Nenhuma ocorrência registrada.' })));
  }
  async function gravar(esc, ok) {
    try { await XL.write(esc); } catch (e) { st.msg = erroExcel(e); st.err = true; return desenhar(); }
    st.msg = ok; st.err = false; await carregar();
  }
  async function adicionar() {
    const d = lerData(st.data);
    const erro = (t) => { st.msg = t; st.err = true; desenhar(); };
    if (d == null) return erro('Digite a data no formato dd/mm/aaaa.');
    if (!st.aluno) return erro('Escolha o aluno. Só aparecem alunos ativos.');
    if (!st.texto.trim()) return erro('Descreva a ocorrência.');
    const k = L.findIndex((r) => r[0] === '' && String(r[2]).trim() === '' && String(r[3]).trim() === '');
    if (k < 0) return erro('Não há mais linhas livres na aba OCORRÊNCIAS (limite de 200).');
    const linha = 5 + k, txt = st.texto.trim(), al = st.aluno; st.texto = ''; st.aluno = '';
    await gravar([['OCORRÊNCIAS', 'B' + linha, [[d]]], ['OCORRÊNCIAS', 'D' + linha + ':E' + linha, [[al, txt]]]], 'Ocorrência registrada.');
  }
  await carregar();
};

/* ================= TRABALHOS ================= */
APP.render.trabalhos = async (main) => {
  const st = { sol: dataTxt(hojeSerial()), ent: '', tema: '', obs: '', msg: '', err: false };
  let D, L;
  async function carregar() { D = D || await ctxDiario(); L = await XL.one('TRABALHOS', 'B5:F64'); desenhar(); }
  function desenhar() {
    const hoje = hojeSerial();
    const itens = L.map((r, k) => ({ r, k })).filter((o) => o.r[0] !== '' || String(o.r[2]).trim()).sort((a, b) => (b.r[0] || 0) - (a.r[0] || 0));
    const abertos = itens.filter((o) => typeof o.r[3] === 'number' && o.r[3] >= hoje).length;
    const lista = h('div', { class: 'list' });
    itens.forEach(({ r }) => {
      const aberto = typeof r[3] === 'number' && r[3] >= hoje;
      lista.append(h('div', { class: 'item' },
        h('div', { class: 'row between' }, h('span', { class: 'name', text: String(r[2] || '') }), h('span', { class: 'badge' + (aberto ? '' : ' gray'), text: aberto ? 'Em andamento' : 'Prazo encerrado' })),
        h('p', { class: 'muted', text: 'Solicitado em ' + dataTxt(r[0]) + ' · entrega ' + (dataTxt(r[3]) || '—') + (String(r[4] || '').trim() ? ' · ' + r[4] : '') })));
    });
    const msg = h('div'); if (st.msg) aviso(msg, st.msg, st.err);
    main.replaceChildren(
      h('div', null, h('h2', { text: 'Trabalhos' }), h('p', { class: 'muted', text: D.disc + ' · ' + abertos + ' em andamento · ' + (itens.length - abertos) + ' encerrados' })),
      h('div', { class: 'card' }, h('h3', { text: 'Novo trabalho' }),
        h('div', { class: 'grid2' },
          h('label', null, 'Solicitado em', h('input', { value: st.sol, placeholder: 'dd/mm/aaaa', oninput: (e) => { st.sol = e.target.value; } })),
          h('label', null, 'Entrega até', h('input', { value: st.ent, placeholder: 'dd/mm/aaaa', oninput: (e) => { st.ent = e.target.value; } }))),
        h('label', { style: 'margin-top:8px' }, 'Tema', h('input', { value: st.tema, oninput: (e) => { st.tema = e.target.value; } })),
        h('label', { style: 'margin-top:8px' }, 'Observações', h('input', { value: st.obs, oninput: (e) => { st.obs = e.target.value; } })),
        h('div', { style: 'margin-top:8px' }, h('button', { class: 'primary', onclick: adicionar, text: 'Cadastrar trabalho' }))),
      msg, h('div', { class: 'card' }, itens.length ? lista : h('p', { class: 'muted', text: 'Nenhum trabalho cadastrado.' })));
  }
  async function adicionar() {
    const s = lerData(st.sol), e = lerData(st.ent);
    const erro = (t) => { st.msg = t; st.err = true; desenhar(); };
    if (s == null || e == null) return erro('Digite as duas datas no formato dd/mm/aaaa.');
    if (e < s) return erro('A entrega não pode ser antes da solicitação.');
    if (!st.tema.trim()) return erro('Informe o tema do trabalho.');
    const k = L.findIndex((r) => r[0] === '' && String(r[2]).trim() === '');
    if (k < 0) return erro('Não há mais linhas livres na aba TRABALHOS (limite de 60).');
    const linha = 5 + k;
    try { await XL.write([['TRABALHOS', 'B' + linha, [[s]]], ['TRABALHOS', 'D' + linha + ':F' + linha, [[st.tema.trim(), e, st.obs.trim()]]]]); }
    catch (x) { return erro(erroExcel(x)); }
    st.tema = ''; st.obs = ''; st.ent = ''; st.msg = 'Trabalho cadastrado.'; st.err = false; await carregar();
  }
  await carregar();
};
