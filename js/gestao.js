/* Elo Escolar · telas da coordenação e da secretaria (painel da gestão e ata) */
'use strict';

const SUFIXO = /\s*\((T|I)\)\s*$/;
function nomeLimpo(n) { return String(n || '').replace(SUFIXO, '').trim(); }
function sitDoNome(n) { const m = SUFIXO.exec(String(n || '')); return m ? m[1] : 'A'; }

/* ================= ALUNOS (CADASTRO) ================= */
APP.render.alunos = async (main) => {
  const st = { lin: [], novoNome: '', novaData: '', msg: '', err: false, errs: {} };
  let orig;
  async function carregar() {
    orig = await XL.one('CADASTRO', 'B4:E28');
    st.lin = orig.map((r) => ({ num: r[0], nome: String(r[1] || '').trim(), sit: String(r[2] || '').trim().toUpperCase(), data: dataTxt(r[3]) }));
    st.errs = {}; desenhar();
  }
  function validar(x) {
    if (!x.nome) return x.sit || x.data ? 'Linha sem nome: apague a situação e a data, ou digite o nome.' : '';
    if (!['A', 'I', 'T'].includes(x.sit)) return 'Escolha a situação (A, I ou T).';
    if (x.data && lerData(x.data) == null) return 'Data inválida: use dd/mm/aaaa.';
    if ((x.sit === 'I' || x.sit === 'T') && !x.data) return 'Para inativar ou transferir, informe a data "A partir de".';
    return '';
  }
  function desenhar() {
    const cont = { A: 0, I: 0, T: 0 };
    st.lin.forEach((x) => { if (x.nome && cont[x.sit] != null) cont[x.sit]++; });
    const lista = h('div', { class: 'list' });
    st.lin.forEach((x, k) => {
      if (!x.nome && !st.errs[k]) return;
      const e = st.errs[k];
      lista.append(h('div', { class: 'item' + (x.sit === 'T' || x.sit === 'I' ? ' blocked' : '') },
        h('label', null, 'Nº ' + x.num, h('input', { value: x.nome, 'aria-label': 'Nome do aluno ' + x.num, onchange: (ev) => { x.nome = ev.target.value.trim(); st.msg = ''; } })),
        h('div', { class: 'grid2' },
          h('label', null, 'Situação', selectDe([{ v: 'A', label: 'A · ativo' }, { v: 'I', label: 'I · inativo' }, { v: 'T', label: 'T · transferido' }], x.sit || 'A', (v) => { x.sit = v; st.msg = ''; desenhar(); }, 'Situação de ' + x.nome)),
          h('label', null, x.sit === 'A' ? 'Incluído em (opcional)' : 'A partir de', h('input', { value: x.data, placeholder: 'dd/mm/aaaa', 'aria-label': 'Data de ' + x.nome, onchange: (ev) => { x.data = ev.target.value.trim(); st.msg = ''; } }))),
        e ? h('div', { class: 'low', role: 'alert', text: e }) : ''));
    });
    const msg = h('div'); if (st.msg) aviso(msg, st.msg, st.err);
    main.replaceChildren(
      h('div', null, h('h2', { text: 'Alunos da turma' }), h('p', { class: 'muted', text: cont.A + ' ativos · ' + cont.I + ' inativos · ' + cont.T + ' transferidos. A ordem não muda: quem sai continua na lista.' })),
      h('div', { class: 'card' }, h('h3', { text: 'Incluir aluno no fim da lista' }),
        h('label', null, 'Nome', h('input', { value: st.novoNome, oninput: (e) => { st.novoNome = e.target.value; } })),
        h('label', { style: 'margin-top:8px' }, 'Data de inclusão (vazio se está desde o início)', h('input', { value: st.novaData, placeholder: 'dd/mm/aaaa', oninput: (e) => { st.novaData = e.target.value; } })),
        h('div', { style: 'margin-top:8px' }, h('button', { onclick: incluir, text: 'Incluir na lista' }))),
      h('div', { class: 'card' }, lista),
      h('div', { class: 'row between' }, h('span', { class: 'muted', text: 'As mudanças chegam aos diários, à ata e aos boletins quando cada arquivo for atualizado.' }), h('button', { class: 'primary', onclick: salvar, text: 'Salvar alterações' })),
      msg);
  }
  function incluir() {
    const k = st.lin.findIndex((x) => !x.nome);
    if (!st.novoNome.trim()) { st.msg = 'Digite o nome do aluno.'; st.err = true; return desenhar(); }
    if (k < 0) { st.msg = 'A turma já tem 25 alunos.'; st.err = true; return desenhar(); }
    if (st.novaData && lerData(st.novaData) == null) { st.msg = 'Data de inclusão inválida: use dd/mm/aaaa.'; st.err = true; return desenhar(); }
    Object.assign(st.lin[k], { nome: st.novoNome.trim(), sit: 'A', data: st.novaData.trim() });
    st.novoNome = ''; st.novaData = '';
    st.msg = 'Aluno colocado como nº ' + st.lin[k].num + '. Clique em Salvar alterações para gravar.'; st.err = false; desenhar();
  }
  async function salvar() {
    st.errs = {}; let n = 0;
    st.lin.forEach((x, k) => { const e = validar(x); if (e) { st.errs[k] = e; n++; } });
    if (n) { st.msg = 'Corrija ' + n + ' linha(s) antes de salvar.'; st.err = true; return desenhar(); }
    const vals = st.lin.map((x) => (x.nome ? [x.nome, x.sit, x.data ? lerData(x.data) : ''] : ['', '', '']));
    try { await XL.write([['CADASTRO', 'C4:E28', vals]]); } catch (e) { st.msg = erroExcel(e); st.err = true; return desenhar(); }
    await carregar(); st.msg = 'Cadastro salvo.'; st.err = false; desenhar();
  }
  await carregar();
};

/* ================= RELATÓRIOS (painel da gestão) ================= */
APP.render.relatorios = async (main) => {
  const [p1, p2, disc, al] = await XL.read([['PAINEL GERAL', 'C7:L7'], ['PAINEL GERAL', 'C11:L11'], ['POR DISCIPLINA', 'B5:O15'], ['ALUNOS', 'A5:R29']]);
  const m = (rot, val) => h('div', { class: 'metric' }, h('div', { class: 'muted', text: rot }), h('div', { class: 'v', text: val }));
  const tab = h('div', { class: 'list' });
  disc.slice(0, 10).forEach((r) => {
    const med = r[4];
    tab.append(h('div', { class: 'item' },
      h('div', { class: 'row between' }, h('span', { class: 'name', text: String(r[0]) }), h('span', { class: typeof med === 'number' && med < 6 ? 'low' : 'name', text: typeof med === 'number' ? fmt(med) : '—' })),
      h('div', { class: 'bar', role: 'img', 'aria-label': 'Média ' + (typeof med === 'number' ? fmt(med) : 'sem notas') }, h('i', { style: 'width:' + (typeof med === 'number' ? Math.max(0, Math.min(100, med * 10)) : 0) + '%' })),
      h('p', { class: 'muted', text: (r[5] || 0) + ' abaixo da média · freq. ' + pct(r[6]) + ' · aulas ' + (r[9] || 0) + '/' + (r[8] || 0) + ' · conteúdo ' + (r[11] || 0) })));
  });
  const alertas = h('div', { class: 'list' });
  al.forEach((r) => {
    if (!String(r[1] || '').trim() || String(r[17]) !== 'A') return;
    const motivos = [];
    if (typeof r[12] === 'number' && r[12] > 0) motivos.push(r[12] + ' disciplina(s) abaixo de 6');
    if (typeof r[14] === 'number' && r[14] < 0.75) motivos.push('frequência de ' + pct(r[14]));
    if (motivos.length) alertas.append(h('div', { class: 'item' }, h('span', { class: 'name', text: r[0] + '. ' + nomeLimpo(r[1]) }), h('span', { class: 'muted', text: motivos.join(' · ') })));
  });
  main.replaceChildren(
    h('div', null, h('h2', { text: 'Relatórios da turma' }), h('p', { class: 'muted', text: 'Valores do painel da gestão. Atualize os vínculos para ver os lançamentos mais recentes dos diários.' })),
    h('div', { class: 'grid2' },
      m('Média geral', typeof p1[0][0] === 'number' ? fmt(p1[0][0]) : '—'),
      m('Alunos com nota < 6', String(p1[0][3] ?? '—')),
      m('Frequência média', pct(p1[0][6])),
      m('Frequência < 75%', String(p1[0][9] ?? '—')),
      m('Aulas dadas / previstas', String(p2[0][0] ?? '—')),
      m('Conteúdo registrado', String(p2[0][6] ?? '—'))),
    h('div', { class: 'card' }, h('h3', { text: 'Por disciplina' }), tab),
    h('div', { class: 'card' }, h('h3', { text: 'Alunos em alerta' }), alertas.childElementCount ? alertas : h('p', { class: 'muted', text: 'Nenhum aluno ativo em alerta.' })));
};

/* ================= CONSELHO DE CLASSE (ata) ================= */
function legendas() {
  const s = Office.context.document.settings;
  const c = s.get('elo.causas'), p = s.get('elo.propostas');
  return { causas: Array.isArray(c) ? c : Array(12).fill(''), propostas: Array.isArray(p) ? p : Array(10).fill('') };
}
function salvarLegendas(lg) {
  return new Promise((res, rej) => {
    const s = Office.context.document.settings;
    s.set('elo.causas', lg.causas); s.set('elo.propostas', lg.propostas);
    s.saveAsync((r) => (r.status === Office.AsyncResultStatus.Succeeded ? res() : rej(r.error)));
  });
}
APP.render.conselho = async (main) => {
  const st = { tri: 1, todos: false, edit: {}, msg: '', err: false, legenda: false, lg: legendas(), parecer: {} };
  let L, discs;
  async function carregar() {
    const aba = st.tri === 'F' ? 'ATA FINAL' : 'ATA ' + st.tri + 'º TRIMESTRE';
    const [lin, cab] = await XL.read([[aba, 'A12:AT36'], ['ATA 1º TRIMESTRE', 'C10:U10']]);
    L = lin; discs = cab[0].filter((x, k) => k % 2 === 0).map(String);
    st.edit = {}; st.parecer = {};
    L.forEach((r, k) => {
      st.edit[k] = { c: r.slice(24, 36).map((v) => String(v).trim() !== ''), p: r.slice(36, 46).map((v) => String(v).trim() !== '') };
      st.parecer[k] = String(r[24] || '');
    });
    desenhar();
  }
  function analisar(r) {
    const baixas = []; for (let d = 0; d < 10; d++) { const n = r[2 + 2 * d]; if (typeof n === 'number' && n > 0 && n < 6) baixas.push(discs[d] + ' ' + fmt(n)); }
    const fr = r[23];
    return { baixas, fr, alerta: baixas.length > 0 || (typeof fr === 'number' && fr < 0.75) };
  }
  function chips(arr, nomes, rot, onT) {
    return h('div', { class: 'chips', role: 'group', 'aria-label': rot }, arr.map((on, j) => h('button', { class: 'chip', 'aria-pressed': on ? 'true' : 'false',
      title: nomes[j] || rot + ' ' + (j + 1), 'aria-label': rot + ' ' + (j + 1) + (nomes[j] ? ': ' + nomes[j] : ''), onclick: () => onT(j), text: String(j + 1) })));
  }
  function desenhar() {
    const lista = h('div', { class: 'list' });
    let n = 0;
    L.forEach((r, k) => {
      const nome = String(r[1] || '').trim();
      if (!nome || sitDoNome(nome) !== 'A') return;
      const a = analisar(r);
      if (!a.alerta && !st.todos) return;
      n++;
      const cab = h('div', { class: 'row between' }, h('span', { class: 'name', text: r[0] + '. ' + nome }), h('span', { class: typeof a.fr === 'number' && a.fr < 0.75 ? 'low' : 'muted', text: 'freq. ' + pct(a.fr) }));
      const info = h('p', { class: a.baixas.length ? 'low' : 'muted', text: a.baixas.length ? 'Abaixo de 6: ' + a.baixas.join(', ') : 'Sem notas abaixo de 6' });
      let corpo;
      if (st.tri === 'F') {
        corpo = h('div', null, h('label', null, 'Parecer do conselho', h('input', { value: st.parecer[k], placeholder: 'Ex.: APROVADO PELO CONSELHO', oninput: (e) => { st.parecer[k] = e.target.value; } })),
          h('button', { class: 'small', style: 'margin-top:6px', onclick: () => gravar([['ATA FINAL', 'Y' + (12 + k), [[st.parecer[k].trim()]]]], 'Parecer de ' + nome + ' salvo.'), text: 'Salvar parecer' }));
      } else {
        const ed = st.edit[k];
        corpo = h('div', null,
          h('p', { class: 'muted', text: 'Causas' }), chips(ed.c, st.lg.causas, 'Causa', (j) => { ed.c[j] = !ed.c[j]; desenhar(); }),
          h('p', { class: 'muted', style: 'margin-top:6px', text: 'Propostas' }), chips(ed.p, st.lg.propostas, 'Proposta', (j) => { ed.p[j] = !ed.p[j]; desenhar(); }),
          h('button', { class: 'small', style: 'margin-top:6px', onclick: () => gravar([['ATA ' + st.tri + 'º TRIMESTRE', 'Y' + (12 + k) + ':AT' + (12 + k), [ed.c.concat(ed.p).map((v) => (v ? 'X' : ''))]]], 'Causas e propostas de ' + nome + ' salvas.'), text: 'Salvar este aluno' }));
      }
      lista.append(h('div', { class: 'item' }, cab, info, corpo));
    });
    const msg = h('div'); if (st.msg) aviso(msg, st.msg, st.err);
    const legenda = st.legenda ? h('div', { class: 'card' }, h('h3', { text: 'Legenda (fica salva neste arquivo)' }),
      ...st.lg.causas.map((t, j) => h('label', null, 'Causa ' + (j + 1), h('input', { value: t, oninput: (e) => { st.lg.causas[j] = e.target.value; } }))),
      ...st.lg.propostas.map((t, j) => h('label', null, 'Proposta ' + (j + 1), h('input', { value: t, oninput: (e) => { st.lg.propostas[j] = e.target.value; } }))),
      h('button', { class: 'primary', style: 'margin-top:8px', onclick: async () => { try { await salvarLegendas(st.lg); st.legenda = false; st.msg = 'Legenda salva.'; st.err = false; } catch (e) { st.msg = erroExcel(e); st.err = true; } desenhar(); }, text: 'Salvar legenda' })) : '';
    main.replaceChildren(
      h('div', null, h('h2', { text: 'Conselho de classe' }), h('p', { class: 'muted', text: n + ' aluno(s) ' + (st.todos ? 'ativos' : 'com nota abaixo de 6 ou frequência abaixo de 75%') })),
      h('div', { class: 'card' }, h('div', { class: 'grid2' },
        h('label', null, 'Ata', selectDe([1, 2, 3].map((t) => ({ v: String(t), label: t + 'º trimestre' })).concat([{ v: 'F', label: 'Ata final (parecer)' }]), String(st.tri), (v) => { st.tri = v === 'F' ? 'F' : +v; st.msg = ''; carregar(); }, 'Ata')),
        h('label', null, 'Mostrar', selectDe([{ v: '0', label: 'Só alunos em alerta' }, { v: '1', label: 'Todos os ativos' }], st.todos ? '1' : '0', (v) => { st.todos = v === '1'; desenhar(); }, 'Mostrar'))),
        st.tri === 'F' ? '' : h('button', { class: 'small', style: 'margin-top:8px', onclick: () => { st.legenda = !st.legenda; desenhar(); }, text: st.legenda ? 'Fechar legenda' : 'Editar legenda das causas e propostas' })),
      legenda, msg, h('div', { class: 'card' }, n ? lista : h('p', { class: 'muted', text: 'Nenhum aluno para mostrar. Atualize os vínculos da ata se os diários tiverem lançamentos novos.' })));
  }
  async function gravar(esc, ok) {
    try { await XL.write(esc); } catch (e) { st.msg = erroExcel(e); st.err = true; return desenhar(); }
    await carregar(); st.msg = ok; st.err = false; desenhar();
  }
  await carregar();
};

/* ================= BOLETINS (ata) ================= */
APP.render.boletins = async (main) => {
  const st = { tri: 1, aluno: 0, msg: '', err: false };
  let T, F, discs;
  async function carregar() {
    const pedidos = [['ATA ' + st.tri + 'º TRIMESTRE', 'A12:X36'], ['ATA 1º TRIMESTRE', 'C10:U10']];
    if (st.tri === 3) pedidos.push(['ATA FINAL', 'A12:Y36']);
    const res = await XL.read(pedidos);
    T = res[0]; discs = res[1][0].filter((x, k) => k % 2 === 0).map(String); F = res[2] || null;
    desenhar();
  }
  function desenhar() {
    const ops = T.map((r, k) => ({ v: String(k), label: String(r[0]) + '. ' + String(r[1] || '').trim() })).filter((o, k) => String(T[k][1] || '').trim());
    if (!ops.find((o) => +o.v === st.aluno) && ops.length) st.aluno = +ops[0].v;
    const r = T[st.aluno] || [], nome = String(r[1] || '').trim(), sit = sitDoNome(nome);
    const tb = h('table', { class: 'tbl' }, h('thead', null, h('tr', null, h('th', { text: 'Disciplina' }), h('th', { text: 'Nota' }), h('th', { text: 'Faltas' }), st.tri === 3 ? h('th', { text: 'Final' }) : '')));
    const corpo = h('tbody'); let todasOk = true;
    discs.forEach((d, j) => {
      const n = r[2 + 2 * j], f = r[3 + 2 * j], fin = F ? F[st.aluno][2 + 2 * j] : null;
      if (st.tri === 3 && !(typeof fin === 'number' && fin >= 6)) todasOk = false;
      corpo.append(h('tr', null, h('td', { text: d }), h('td', { class: 'n' + (typeof n === 'number' && n > 0 && n < 6 ? ' low' : ''), text: typeof n === 'number' && n > 0 ? fmt(n) : '—' }), h('td', { class: 'n', text: String(f ?? '') }),
        st.tri === 3 ? h('td', { class: 'n' + (typeof fin === 'number' && fin > 0 && fin < 6 ? ' low' : ''), text: typeof fin === 'number' && fin > 0 ? fmt(fin) : '—' }) : ''));
    });
    tb.append(corpo);
    let situacao;
    if (sit === 'T') situacao = 'TRANSFERIDO';
    else if (sit === 'I') situacao = 'INATIVO';
    else if (st.tri < 3) situacao = 'Parcial · definida no fim do ano';
    else { const par = String(F[st.aluno][24] || '').trim(); const fr = F[st.aluno][23]; situacao = par || (todasOk && typeof fr === 'number' && fr >= 0.75 ? 'APROVADO(A)' : 'AGUARDANDO CONSELHO'); }
    const msg = h('div'); if (st.msg) aviso(msg, st.msg, st.err);
    main.replaceChildren(
      h('div', null, h('h2', { text: 'Boletins' }), h('p', { class: 'muted', text: 'Prévia montada a partir das atas. Para imprimir, abra a aba do boletim.' })),
      h('div', { class: 'card' }, h('div', { class: 'grid2' },
        h('label', null, 'Trimestre', selectDe([1, 2, 3].map((t) => ({ v: String(t), label: t + 'º trimestre' })), String(st.tri), (v) => { st.tri = +v; st.msg = ''; carregar(); }, 'Trimestre')),
        h('label', null, 'Aluno', selectDe(ops, String(st.aluno), (v) => { st.aluno = +v; desenhar(); }, 'Aluno')))),
      h('div', { class: 'card' },
        h('div', { class: 'row between' }, h('span', { class: 'name', text: nomeLimpo(nome) }), h('span', { class: 'muted', text: 'Frequência ' + pct(st.tri === 3 ? F[st.aluno][23] : r[23]) })),
        tb, h('p', { style: 'margin-top:8px' }, 'Situação: ', h('b', { text: situacao }))),
      h('button', { class: 'primary', onclick: async () => { try { await XL.activate('BOLETIM ' + st.tri + 'º TRIMESTRE'); st.msg = 'A aba BOLETIM ' + st.tri + 'º TRIMESTRE está aberta. Use Arquivo › Imprimir para gerar o PDF ou imprimir.'; st.err = false; } catch (e) { st.msg = erroExcel(e); st.err = true; } desenhar(); }, text: 'Abrir boletins do ' + st.tri + 'º trimestre para imprimir' }),
      msg);
  }
  await carregar();
};
