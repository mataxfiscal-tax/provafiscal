import express from 'express';
import { createServer as createViteServer } from 'vite';
import Database from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import { fileURLToPath } from 'url';
import nodemailer from 'nodemailer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Database
const db = new Database('database.sqlite');

db.exec(`
  CREATE TABLE IF NOT EXISTS candidates (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    cpf TEXT,
    start_time TEXT NOT NULL,
    end_time TEXT,
    tab_switches INTEGER DEFAULT 0,
    score REAL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS questions (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    text TEXT NOT NULL,
    option_a TEXT,
    option_b TEXT,
    option_c TEXT,
    option_d TEXT,
    correct_option TEXT,
    theme TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS exam_responses (
    id TEXT PRIMARY KEY,
    candidate_id TEXT NOT NULL,
    question_id TEXT NOT NULL,
    selected_option TEXT,
    discursive_answer TEXT,
    is_correct_auto BOOLEAN NOT NULL,
    justification_text TEXT,
    manager_override BOOLEAN DEFAULT 0,
    FOREIGN KEY (candidate_id) REFERENCES candidates(id),
    FOREIGN KEY (question_id) REFERENCES questions(id)
  );
`);

const MC_Q = [
  { id:1,  num:'01', theme:'NF-e / Obrigações',  text:'A nota fiscal eletrônica (NF-e) deve ser emitida:', opts:{A:'Apenas quando há circulação de mercadoria',B:'Em toda operação tributada, mesmo que não haja circulação física',C:'Apenas quando a empresa é do regime normal',D:'Somente se houver ICMS destacado'}, correct:'B' },
  { id:2,  num:'02', theme:'ICMS',               text:'A alíquota padrão de ICMS no estado do RJ é:', opts:{A:'12%',B:'17%',C:'18%',D:'25%'}, correct:'C' },
  { id:3,  num:'03', theme:'IRPJ/CSLL',          text:'Sobre a equiparação a industrial no Lucro Presumido:', opts:{A:'A equiparação não muda a base de cálculo dos tributos federais',B:'É irrelevante para o cálculo de IRPJ e CSLL',C:'Muda a natureza da receita e impacta diretamente a base de cálculo',D:'Só se aplica a empresas do Simples Nacional'}, correct:'C' },
  { id:4,  num:'04', theme:'PIS/COFINS',         text:'Quais das despesas abaixo geram crédito de PIS e COFINS para empresas no Lucro Real?', opts:{A:'Aluguel de imóvel utilizado no administrativo',B:'Energia elétrica do almoxarifado',C:'Combustível usado no transporte da mercadoria',D:'Compra de móveis para diretoria'}, correct:'C' },
  { id:5,  num:'05', theme:'ICMS',               text:'Sobre o princípio da essencialidade no ICMS, é correto afirmar:', opts:{A:'Produtos mais essenciais devem pagar alíquota mais alta',B:'Produtos supérfluos devem ter alíquota reduzida',C:'Produtos essenciais devem ter alíquota menor de ICMS',D:'O princípio da essencialidade só se aplica a PIS e COFINS'}, correct:'C' },
  { id:22, num:'22', theme:'CFOP',               text:'O código fiscal de operações e prestações (CFOP) serve para:', opts:{A:'Identificar o valor do ICMS a recolher',B:'Determinar o regime tributário da empresa',C:'Classificar a natureza da operação de entrada ou saída de mercadoria',D:'Substituir o NCM na nota fiscal'}, correct:'C' },
  { id:23, num:'23', theme:'ICMS-ST',            text:'Em uma operação interestadual com ICMS-ST, quem é responsável por recolher o ICMS-ST?', opts:{A:'Sempre o comprador',B:'Sempre o vendedor',C:'Depende da cláusula no convênio e da legislação estadual',D:'O ICMS-ST não se aplica em operações interestaduais'}, correct:'C' },
  { id:24, num:'24', theme:'ICMS-ST',            text:'Qual das alternativas representa corretamente o efeito do regime de Substituição Tributária no recolhimento do ICMS?', opts:{A:'O ICMS é sempre recolhido na entrada da mercadoria pelo destinatário.',B:'O ICMS-ST é antecipado e cobrado pelo contribuinte substituto na etapa inicial.',C:'O ICMS-ST é isento nas operações internas.',D:'O ICMS-ST só se aplica a produtos importados.'}, correct:'B' },
  { id:25, num:'25', theme:'EFD / Obrigações',   text:'Qual dos itens abaixo está INCORRETO em relação à EFD-ICMS/IPI?', opts:{A:'Deve ser entregue mensalmente pelas empresas do regime normal.',B:'Contém informações sobre apuração do ICMS e do IPI.',C:'Pode substituir a entrega da GIA em todos os estados.',D:'Deve ser assinada com certificado digital do responsável legal ou procurador.'}, correct:'C' },
  { id:26, num:'26', theme:'Benefício Fiscal',   text:'Uma empresa do Lucro Real no RJ realiza venda com benefícios fiscais condicionados. Ela deve:', opts:{A:'Ignorar o benefício se estiver no Lucro Real.',B:'Apenas informar o benefício na nota fiscal.',C:'Cumprir integralmente as condições e manter controle documental.',D:'Não precisa cumprir nenhuma condição por ser benefício estadual.'}, correct:'C' },
];

const DISC_Q = [
  { id:6,  num:'06', theme:'ICMS-ST',                text:'Calcule o ICMS a pagar de uma venda interestadual de mercadoria sujeita à substituição tributária saída do Rio de Janeiro com destino São Paulo. Apresente todos os passos da apuração, inclusive MVA (40%) e imposto retido.' },
  { id:7,  num:'07', theme:'Benefício Fiscal / NF-e', text:'Dada uma venda no estado do RJ com benefício fiscal condicionado, explique como lançar essa operação na NF-e e quais cuidados precisam ser tomados para garantir o direito ao benefício.' },
  { id:8,  num:'08', theme:'ICMS / DIFAL',            text:'A empresa vende um produto para consumidor final não contribuinte localizado em outro estado. Explique como se dá a tributação do ICMS nesse caso, e qual obrigação acessória é impactada.' },
  { id:9,  num:'09', theme:'Regime Especial ICMS',    text:'Uma empresa com regime especial de ICMS no RJ apura com base em percentual fixo sobre o faturamento. Calcule o ICMS devido no mês e demonstre como isso afeta o crédito fiscal da empresa.' },
  { id:10, num:'10', theme:'Crédito Presumido ICMS',  text:'Em operação com regime de crédito presumido de ICMS, demonstre como o valor presumido é aplicado na apuração mensal, reduzindo o imposto a pagar.' },
  { id:11, num:'11', theme:'IRPJ / CSLL',             text:'Simule o cálculo completo de IRPJ e CSLL de uma empresa do Lucro Presumido equiparada a industrial. Aponte todas as bases de cálculo envolvidas.' },
  { id:12, num:'12', theme:'PIS/COFINS – Créditos',   text:'Uma empresa do Lucro Real teve diversas despesas ao longo do mês. Identifique quais geram crédito de PIS e COFINS e justifique:\n• Frete de venda\n• Energia do setor administrativo\n• Aluguel de depósito\n• Compra de uniforme para operação' },
  { id:13, num:'13', theme:'NF-e / CFOP',             text:'Em uma venda tributada, a empresa usou o CFOP incorreto (CFOP de operação isenta), gerando omissão do ICMS. Como resolver a situação sem precisar cancelar a nota fiscal?' },
  { id:14, num:'14', theme:'Crédito Acumulado ICMS',  text:'Descreva o procedimento correto para recuperação de crédito acumulado de ICMS no estado do RJ. Quais documentos e sistemas estão envolvidos nesse processo?' },
  { id:15, num:'15', theme:'PIS/COFINS – Exclusão',   text:'Explique como a exclusão do ICMS da base de cálculo do PIS/COFINS impacta a apuração desses tributos, e quais cuidados a empresa deve ter ao aplicar essa tese.' },
  { id:17, num:'17', theme:'CFOP',                    text:'Demonstre a diferença entre CFOP 5.101 e CFOP 5.405, e o impacto de usar um ou outro de forma incorreta na tributação e nos registros fiscais.' },
  { id:18, num:'18', theme:'ICMS – Alíquotas',        text:'Diferencie o uso da alíquota interna e interestadual no ICMS. Dê exemplo prático de erro comum e como evitar.' },
  { id:19, num:'19', theme:'DIFAL',                   text:'Explique como se calcula o diferencial de alíquota (DIFAL) em vendas para consumidor final não contribuinte. Quais campos devem ser preenchidos na nota fiscal?' },
  { id:21, num:'21', theme:'CFOP / SPED',             text:'Uma empresa do Lucro Presumido lançou o CFOP 6.102 (isenta) ao invés de 6.101 (tributada) em venda interestadual. O cliente já usou o crédito do ICMS e a NF-e não pode ser cancelada. Como resolver esse erro de forma legal, sem gerar mais ICMS a pagar e sem invalidar o crédito do destinatário? Explique todas as alternativas (carta de correção, SPED, obrigações acessórias) com fundamentação legal.' },
  { id:27, num:'27', theme:'ICMS / IPI',              text:'Explique a diferença entre ICMS e IPI e quando cada um se aplica.' },
  { id:28, num:'28', theme:'NCM',                     text:'O que é NCM e qual sua importância na nota fiscal? Dê um exemplo.' },
  { id:29, num:'29', theme:'Classificação Fiscal',    text:'Descreva os cuidados na classificação fiscal (NCM) e os riscos de erro. Dê um exemplo prático.' },
];

// Seed Questions if empty
const stmt = db.prepare('SELECT COUNT(*) as count FROM questions');
const { count } = stmt.get() as { count: number };
if (count === 0) {
  const insertQuestion = db.prepare(`
    INSERT INTO questions (id, type, text, option_a, option_b, option_c, option_d, correct_option, theme)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  
  for (const q of MC_Q) {
    insertQuestion.run(q.id.toString(), 'MC', q.text, q.opts.A, q.opts.B, q.opts.C, q.opts.D, q.correct, q.theme);
  }
  for (const q of DISC_Q) {
    insertQuestion.run(q.id.toString(), 'DISC', q.text, null, null, null, null, null, q.theme);
  }
}

// API Routes
app.post('/api/exam/start', (req, res) => {
  const { name, email, cpf } = req.body;
  const id = uuidv4();
  const start_time = new Date().toISOString();
  
  const insert = db.prepare('INSERT INTO candidates (id, name, email, cpf, start_time) VALUES (?, ?, ?, ?, ?)');
  insert.run(id, name, email, cpf, start_time);
  
  res.json({ id });
});

app.get('/api/exam/questions', (req, res) => {
  const questions = db.prepare('SELECT id, type, text, option_a, option_b, option_c, option_d, theme FROM questions').all();
  res.json(questions);
});

app.post('/api/exam/autosave', (req, res) => {
  const { candidate_id, question_id, selected_option, discursive_answer, justification_text } = req.body;
  
  const q = db.prepare('SELECT type, correct_option FROM questions WHERE id = ?').get(question_id) as { type: string, correct_option: string };
  if (!q) return res.status(404).json({ error: 'Question not found' });

  let isCorrect = false;
  if (q.type === 'MC') {
    isCorrect = q.correct_option === selected_option;
  }

  const existing = db.prepare('SELECT id FROM exam_responses WHERE candidate_id = ? AND question_id = ?').get(candidate_id, question_id) as { id: string } | undefined;

  if (existing) {
    db.prepare(`
      UPDATE exam_responses
      SET selected_option = ?, discursive_answer = ?, is_correct_auto = ?, justification_text = ?
      WHERE id = ?
    `).run(selected_option || null, discursive_answer || null, isCorrect ? 1 : 0, justification_text || null, existing.id);
  } else {
    db.prepare(`
      INSERT INTO exam_responses (id, candidate_id, question_id, selected_option, discursive_answer, is_correct_auto, justification_text)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(uuidv4(), candidate_id, question_id, selected_option || null, discursive_answer || null, isCorrect ? 1 : 0, justification_text || null);
  }

  res.json({ success: true });
});

app.post('/api/exam/submit', (req, res) => {
  const { candidate_id, responses, tab_switches } = req.body;
  const end_time = new Date().toISOString();
  
  const updateCandidate = db.prepare('UPDATE candidates SET end_time = ?, tab_switches = ? WHERE id = ?');
  updateCandidate.run(end_time, tab_switches, candidate_id);
  
  let correctCount = 0;
  const insertResponse = db.prepare(`
    INSERT INTO exam_responses (id, candidate_id, question_id, selected_option, discursive_answer, is_correct_auto, justification_text)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  
  const getQuestion = db.prepare('SELECT type, correct_option FROM questions WHERE id = ?');
  const checkExisting = db.prepare('SELECT id FROM exam_responses WHERE candidate_id = ? AND question_id = ?');
  const updateResponse = db.prepare(`
    UPDATE exam_responses
    SET selected_option = ?, discursive_answer = ?, is_correct_auto = ?, justification_text = ?
    WHERE id = ?
  `);
  
  const insertMany = db.transaction((responses) => {
    for (const resp of responses) {
      const q = getQuestion.get(resp.question_id) as { type: string, correct_option: string };
      let isCorrect = false;
      if (q.type === 'MC') {
        isCorrect = q.correct_option === resp.selected_option;
        if (isCorrect) correctCount++;
      }
      
      const existing = checkExisting.get(candidate_id, resp.question_id) as { id: string } | undefined;
      
      if (existing) {
        updateResponse.run(
          resp.selected_option || null,
          resp.discursive_answer || null,
          isCorrect ? 1 : 0,
          resp.justification_text || null,
          existing.id
        );
      } else {
        insertResponse.run(
          uuidv4(),
          candidate_id,
          resp.question_id,
          resp.selected_option || null,
          resp.discursive_answer || null,
          isCorrect ? 1 : 0,
          resp.justification_text || null
        );
      }
    }
  });
  
  insertMany(responses);
  
  // Update score
  const totalQuestions = db.prepare('SELECT COUNT(*) as count FROM questions').get() as { count: number };
  const score = (correctCount / totalQuestions.count) * 10;
  db.prepare('UPDATE candidates SET score = ? WHERE id = ?').run(score, candidate_id);
  
  // Send email notification to manager
  try {
    const candidate = db.prepare('SELECT name, email FROM candidates WHERE id = ?').get(candidate_id) as { name: string, email: string };
    
    let transporter;
    
    if (process.env.SMTP_HOST) {
      transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT || '587'),
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        }
      });
    } else {
      // Fallback to Ethereal for testing if no SMTP is configured
      const testAccount = await nodemailer.createTestAccount();
      transporter = nodemailer.createTransport({
        host: testAccount.smtp.host,
        port: testAccount.smtp.port,
        secure: testAccount.smtp.secure,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass
        }
      });
    }

    const info = await transporter.sendMail({
      from: '"Sistema de Avaliação" <noreply@gtconbrasil.com.br>',
      to: 'nit4@gtconbrasil.com.br',
      subject: `Nova Prova Finalizada - ${candidate.name}`,
      text: `O candidato ${candidate.name} (${candidate.email}) acabou de finalizar a prova.\n\nAcesse o painel do gestor para visualizar o resultado e corrigir as questões discursivas.`,
      html: `
        <h2>Nova Prova Finalizada</h2>
        <p>O candidato <strong>${candidate.name}</strong> (${candidate.email}) acabou de finalizar a prova.</p>
        <p>Acesse o painel do gestor para visualizar o resultado, as justificativas e corrigir as questões discursivas.</p>
        <br/>
        <p><a href="${process.env.APP_URL || 'http://localhost:3000'}/manager" style="background-color: #10b981; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Acessar Painel do Gestor</a></p>
      `
    });

    console.log("Email sent: %s", info.messageId);
    if (!process.env.SMTP_HOST) {
      console.log("Preview URL: %s", nodemailer.getTestMessageUrl(info));
    }
  } catch (error) {
    console.error("Failed to send email notification:", error);
  }

  res.json({ success: true });
});

app.post('/api/manager/login', (req, res) => {
  const { password } = req.body;
  if (password === (process.env.MANAGER_PASSWORD || 'admin123')) {
    res.json({ success: true, token: 'auth-token-secret' });
  } else {
    res.status(401).json({ error: 'Senha incorreta' });
  }
});

app.get('/api/manager/candidates', (req, res) => {
  const candidates = db.prepare('SELECT * FROM candidates ORDER BY start_time DESC').all();
  
  // Add pending reviews count
  const withPending = candidates.map((c: any) => {
    const pending = db.prepare(`
      SELECT COUNT(*) as count FROM exam_responses r
      JOIN questions q ON r.question_id = q.id
      WHERE r.candidate_id = ? AND (
        (q.type = 'DISC' AND r.manager_override = 0) OR
        (q.type = 'MC' AND r.is_correct_auto = 0 AND r.justification_text IS NOT NULL AND r.manager_override = 0)
      )
    `).get(c.id) as { count: number };
    return { ...c, pending_reviews: pending.count };
  });
  
  res.json(withPending);
});

app.get('/api/manager/candidate/:id', (req, res) => {
  const candidate = db.prepare('SELECT * FROM candidates WHERE id = ?').get(req.params.id);
  if (!candidate) return res.status(404).json({ error: 'Candidate not found' });
  
  const responses = db.prepare(`
    SELECT r.*, q.type, q.text, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_option, q.theme
    FROM exam_responses r
    JOIN questions q ON r.question_id = q.id
    WHERE r.candidate_id = ?
  `).all(req.params.id);
  
  res.json({ candidate, responses });
});

app.post('/api/manager/override', (req, res) => {
  const { response_id, candidate_id } = req.body;
  
  db.prepare('UPDATE exam_responses SET manager_override = 1 WHERE id = ?').run(response_id);
  
  // Recalculate score
  const responses = db.prepare('SELECT is_correct_auto, manager_override FROM exam_responses WHERE candidate_id = ?').all(candidate_id) as any[];
  let correctCount = 0;
  responses.forEach(r => {
    if (r.is_correct_auto || r.manager_override) correctCount++;
  });
  
  const totalQuestions = db.prepare('SELECT COUNT(*) as count FROM questions').get() as { count: number };
  const score = (correctCount / totalQuestions.count) * 10;
  db.prepare('UPDATE candidates SET score = ? WHERE id = ?').run(score, candidate_id);
  
  res.json({ success: true, newScore: score });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
