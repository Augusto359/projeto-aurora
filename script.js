const SUPABASE_URL = 'https://mnafzxskxnaadihumwlf.supabase.co';
const SUPABASE_KEY = 'sb_publishable_sZ64nO3c-xBjBY9O2muc2g_iLuXUuXQ';
const MATERIALS_BUCKET = 'materials-images';
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let state = {
  users: [],
  currentUser: JSON.parse(localStorage.getItem('aurora_current_user')) || null,
  lessons: [],
  materials: [],
  completedIds: [],
  comments: [],
  quizAnswers: [],
  testimonials: [],
  activeLessonId: null,
  activeMaterialFilter: 'Todos',
  isAdminAuthenticated: false
};

function escapeHTML(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeImageSrc(src) {
  if (!src) return false;
  const trimmed = src.trim();
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^\.?\/?assets\/img\/[\w\-./%]+$/i.test(trimmed)) return true;
  return false;
}

async function uploadMaterialImage(file) {
  if (!file) return '';
  const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = `guides/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${cleanName}`;

  const { error: uploadError } = await db.storage
    .from(MATERIALS_BUCKET)
    .upload(filePath, file, { cacheControl: '3600', upsert: false });

  if (uploadError) {
    throw new Error(`Falha ao enviar imagem "${file.name}": ${uploadError.message}`);
  }

  const { data } = db.storage.from(MATERIALS_BUCKET).getPublicUrl(filePath);
  return data?.publicUrl || '';
}

function maskCPF(value) {
  return value
    .replace(/\D/g, '')
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

function isPlaceholderVideo(url) {
  return !url || url.includes('COLE_AQUI') || (!url.startsWith('http://') && !url.startsWith('https://'));
}

function formatYouTubeUrl(url) {
  if (isPlaceholderVideo(url)) return '';
  if (url.includes('/embed/')) return url;
  const regExp = /(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\n?#]+)/;
  const match = url.match(regExp);
  return match && match[1] ? `https://www.youtube.com/embed/${match[1]}` : url;
}

async function loadCloudData() {
  const [resLessons, resMats, resFeedbacks, resComments, sessionRes] = await Promise.all([
    db.from('lessons').select('*').order('created_at', { ascending: true }),
    db.from('materials').select('*').order('created_at', { ascending: true }),
    db.from('feedbacks').select('*').order('created_at', { ascending: true }),
    db.from('comments').select('*').order('created_at', { ascending: true }),
    db.auth.getSession()
  ]);

  if (resLessons.data) state.lessons = resLessons.data;
  if (resMats.data) state.materials = resMats.data;
  if (resFeedbacks.data) state.testimonials = resFeedbacks.data;
  if (resComments.data) state.comments = resComments.data;
  state.isAdminAuthenticated = Boolean(sessionRes?.data?.session);

  if (state.currentUser) {
    const { data: progData } = await db
      .from('progress')
      .select('lesson_id')
      .eq('user_email', state.currentUser.email);
    if (progData) state.completedIds = progData.map(p => p.lesson_id);
  }

  if (state.isAdminAuthenticated) {
    const [resUsers, resQuiz] = await Promise.all([
      db.from('students').select('*').order('created_at', { ascending: false }),
      db.from('quiz_answers').select('*').order('created_at', { ascending: false })
    ]);
    if (resUsers.data) state.users = resUsers.data;
    if (resQuiz.data) state.quizAnswers = resQuiz.data;
  } else {
    state.users = [];
    state.quizAnswers = [];
  }
}

function setupMobileNavbar() {
  const navContent = document.querySelector('.nav-content');
  const navLinks = document.querySelector('.nav-links');
  if (!navContent || !navLinks) return;

  const menuBtn = document.createElement('button');
  menuBtn.type = 'button';
  menuBtn.className = 'mobile-menu-btn';
  menuBtn.textContent = '☰ Menu';
  navContent.insertBefore(menuBtn, navLinks);

  menuBtn.addEventListener('click', () => {
    const isOpen = navLinks.classList.toggle('open');
    menuBtn.textContent = isOpen ? '✕ Fechar' : '☰ Menu';
  });

  const authBtn = document.getElementById('open-profile-btn');
  if (authBtn) {
    authBtn.textContent = state.currentUser
      ? `Olá, ${state.currentUser.name.split(' ')[0]}`
      : 'Entrar / Cadastrar';
    authBtn.addEventListener('click', () => {
      window.location.href = 'login.html';
    });
  }
}

function injectCertificateModal() {
  const certHTML = `
    <div id="certificate-modal" class="modal-overlay hidden">
      <div class="certificate-sheet" id="certificate-print-area">
        <div class="cert-border">
          <div class="cert-logos">
            <span>ESPAÇO AURORA</span><span>•</span><span>EQUIPE NITRONEEDLES</span><span>•</span><span>ASSOCIAÇÃO CASA DE ABIGAIL</span>
          </div>
          <p class="cert-kicker">CERTIFICADO DE CONCLUSÃO</p>
          <h2>Certificamos que</h2>
          <h1 id="cert-student-name" class="cert-name">Nome da Aluna</h1>
          <p id="cert-student-cpf" style="font-weight: 700; color: var(--brand-blue); margin-bottom: 0.5rem;"></p>
          <p class="cert-body">
            concluiu com êxito todas as aulas e atividades formativas disponíveis na trilha educacional do
            <strong>Espaço Aurora — Ciência, Empreendedorismo e STEM Racing</strong>.
          </p>
          <p id="cert-date" class="cert-date"></p>
          <div class="cert-signatures">
            <div><div class="sig-line"></div><span>Coordenação Espaço Aurora</span></div>
            <div><div class="sig-line"></div><span>Equipe NitroNeedles</span></div>
          </div>
        </div>
        <div class="cert-actions no-print">
          <button type="button" onclick="window.print()" class="btn btn-orange">Salvar PDF / Imprimir</button>
          <button type="button" id="close-cert-btn" class="btn btn-ghost">Fechar</button>
        </div>
      </div>
    </div>
  `;
  document.body.insertAdjacentHTML('beforeend', certHTML);
}

document.addEventListener('DOMContentLoaded', async () => {
  setupMobileNavbar();
  injectCertificateModal();
  await loadCloudData();

  if (state.lessons.length > 0 && !state.activeLessonId) {
    state.activeLessonId = state.lessons[0].id;
  }

  renderAll();
  setupGlobalEvents();
});

function renderAll() {
  updateGreetingAndProgress();
  renderLoginPage();
  renderCursosPage();
  renderMaterialsPage();
  renderTestimonialsPage();
  renderAdminPage();
}

function updateGreetingAndProgress() {
  const greetingEl = document.getElementById('student-greeting');
  if (greetingEl) {
    greetingEl.textContent = state.currentUser
      ? `Olá, ${state.currentUser.name}! Conclua todas as aulas publicadas para liberar seu certificado.`
      : 'Faça login ou cadastre-se para salvar seu progresso e emitir seu certificado ao final.';
  }

  const total = state.lessons.length;
  const doneCount = state.completedIds.filter(id => state.lessons.some(l => l.id === id)).length;
  const percent = total === 0 ? 0 : Math.round((doneCount / total) * 100);

  const textEl = document.getElementById('progress-text');
  const pctEl = document.getElementById('progress-percent');
  const fillEl = document.getElementById('progress-fill');
  const countBadge = document.getElementById('module-count-badge');

  if (textEl) textEl.textContent = `${doneCount} de ${total} aulas concluídas`;
  if (pctEl) pctEl.textContent = `${percent}%`;
  if (fillEl) fillEl.style.width = `${percent}%`;
  if (countBadge) countBadge.textContent = `${total} ${total === 1 ? 'aula' : 'aulas'}`;

  const isAllDone = total > 0 && doneCount === total;
  const heroCertBtn = document.getElementById('hero-cert-btn');
  const sideCertBtn = document.getElementById('sidebar-cert-btn');

  if (heroCertBtn) {
    heroCertBtn.disabled = !isAllDone;
    heroCertBtn.textContent = isAllDone
      ? 'Certificado Liberado! Clique para Emitir'
      : 'Certificado Bloqueado (Conclua as aulas)';
  }
  if (sideCertBtn) sideCertBtn.disabled = !isAllDone;
}

function renderCursosPage() {
  const listEl = document.getElementById('lesson-list');
  if (!listEl) return;

  listEl.innerHTML = '';
  state.lessons.forEach((lesson) => {
    const isDone = state.completedIds.includes(lesson.id);
    const isActive = lesson.id === state.activeLessonId;

    const item = document.createElement('div');
    item.className = `lesson-item ${isActive ? 'active' : ''}`;
    item.innerHTML = `<span>${escapeHTML(lesson.title)}</span><span class="status-dot ${isDone ? 'done' : ''}"></span>`;
    item.addEventListener('click', () => {
      state.activeLessonId = lesson.id;
      renderCursosPage();
      if (window.innerWidth <= 860) {
        document.querySelector('.lesson-viewer')?.scrollIntoView({ behavior: 'smooth' });
      }
    });
    listEl.appendChild(item);
  });

  const lesson = state.lessons.find(l => l.id === state.activeLessonId);
  if (!lesson) return;

  document.getElementById('lesson-category').textContent = lesson.category;
  document.getElementById('lesson-title').textContent = lesson.title;
  document.getElementById('lesson-content').textContent = lesson.content;

  const videoWrapper = document.getElementById('video-wrapper');
  const placeholderBox = document.getElementById('video-placeholder-box');
  const iframe = document.getElementById('lesson-video');

  if (isPlaceholderVideo(lesson.video_url)) {
    videoWrapper.classList.add('hidden');
    placeholderBox.classList.remove('hidden');
    iframe.src = '';
  } else {
    videoWrapper.classList.remove('hidden');
    placeholderBox.classList.add('hidden');
    iframe.src = formatYouTubeUrl(lesson.video_url);
  }

  const completeBtn = document.getElementById('mark-complete-btn');
  const isDone = state.completedIds.includes(lesson.id);
  completeBtn.textContent = isDone ? '✓ Aula Concluída' : 'Marcar como Concluída';
  completeBtn.classList.toggle('completed', isDone);

  const quizContainer = document.getElementById('quiz-questions-container');
  quizContainer.innerHTML = '';
  (lesson.questions || []).forEach((q, idx) => {
    const div = document.createElement('div');
    div.className = 'quiz-question-item';
    div.innerHTML = `<label>${idx + 1}. ${escapeHTML(q)}</label><input type="text" required placeholder="Sua resposta ou dúvida...">`;
    quizContainer.appendChild(div);
  });

  const commentsList = document.getElementById('comments-list');
  const lessonComments = state.comments.filter(c => c.lesson_id === lesson.id);
  commentsList.innerHTML = lessonComments.length === 0
    ? '<p class="muted"><small>Nenhuma dúvida enviada nesta aula ainda. Seja a primeira!</small></p>'
    : '';
  lessonComments.forEach(c => {
    const div = document.createElement('div');
    div.className = 'comment-bubble';
    div.innerHTML = `<small><strong>${escapeHTML(c.author)}</strong> • ${escapeHTML(c.date_str)}</small><p>${escapeHTML(c.text)}</p>`;
    commentsList.appendChild(div);
  });
}

function renderMaterialsPage() {
  const grid = document.getElementById('materials-grid');
  if (!grid) return;

  const filtered = state.activeMaterialFilter === 'Todos'
    ? state.materials
    : state.materials.filter(m => m.category === state.activeMaterialFilter);

  grid.innerHTML = filtered.length === 0
    ? '<p class="muted">Nenhum material publicado nesta categoria ainda.</p>'
    : '';

  filtered.forEach(mat => {
    const card = document.createElement('article');
    card.className = 'material-card';
    card.innerHTML = `
      <div>
        <span class="badge badge-purple">${escapeHTML(mat.category)}</span>
        <h3>${escapeHTML(mat.title)}</h3>
        <p>${escapeHTML(mat.summary)}</p>
      </div>
      <div class="material-actions">
        <button type="button" class="btn btn-blue full-width">Ler Apostila Completa</button>
      </div>
    `;
    card.querySelector('button').addEventListener('click', () => {
      document.getElementById('reader-category').textContent = mat.category;
      document.getElementById('reader-title').textContent = mat.title;
      document.getElementById('reader-summary').textContent = mat.summary;

      const readerBody = document.getElementById('reader-body');
      readerBody.textContent = mat.content;

      const existingGallery = document.getElementById('reader-images-gallery');
      if (existingGallery) existingGallery.remove();

      const imgs = [mat.image_url_1, mat.image_url_2].filter(isSafeImageSrc);
      if (imgs.length > 0) {
        const gallery = document.createElement('div');
        gallery.id = 'reader-images-gallery';
        gallery.style.display = 'grid';
        gallery.style.gridTemplateColumns = imgs.length > 1 ? 'repeat(auto-fit, minmax(200px, 1fr))' : '1fr';
        gallery.style.gap = '0.75rem';
        gallery.style.marginTop = '1rem';

        imgs.forEach((src) => {
          const imgEl = document.createElement('img');
          imgEl.src = src;
          imgEl.alt = mat.title;
          imgEl.style.width = '100%';
          imgEl.style.maxHeight = '280px';
          imgEl.style.objectFit = 'cover';
          imgEl.style.borderRadius = '10px';
          gallery.appendChild(imgEl);
        });

        readerBody.insertAdjacentElement('afterend', gallery);
      }

      const linkBox = document.getElementById('reader-link-box');
      const linkEl = document.getElementById('reader-external-link');
      if (mat.external_link && (mat.external_link.startsWith('https://') || mat.external_link.startsWith('http://'))) {
        linkEl.href = mat.external_link;
        linkBox.classList.remove('hidden');
      } else {
        linkBox.classList.add('hidden');
      }
      document.getElementById('material-reader-modal').classList.remove('hidden');
    });
    grid.appendChild(card);
  });
}

function renderLoginPage() {
  const tabsBox = document.getElementById('auth-tabs-box');
  const profileBox = document.getElementById('logged-profile-box');
  if (!tabsBox || !profileBox) return;

  if (state.currentUser) {
    tabsBox.classList.add('hidden');
    profileBox.classList.remove('hidden');
    document.getElementById('prof-name').textContent = state.currentUser.name;
    document.getElementById('prof-cpf').textContent = state.currentUser.cpf;
    document.getElementById('prof-birth').textContent = state.currentUser.birth;
    document.getElementById('prof-city').textContent = state.currentUser.city;
    document.getElementById('prof-email').textContent = state.currentUser.email;
    document.getElementById('prof-source').textContent = state.currentUser.source;
  } else {
    tabsBox.classList.remove('hidden');
    profileBox.classList.add('hidden');
  }
}

function renderTestimonialsPage() {
  const container = document.getElementById('testimonials-list');
  if (!container) return;
  container.querySelectorAll('.dynamic-item').forEach(el => el.remove());

  state.testimonials.forEach(t => {
    if (t.type === 'Depoimento') {
      const card = document.createElement('article');
      card.className = 'testimonial-card dynamic-item';
      card.innerHTML = `<p>"${escapeHTML(t.message)}"</p><strong>— ${escapeHTML(t.name)}</strong>`;
      container.appendChild(card);
    }
  });
}

function renderAdminPage() {
  const loginBox = document.getElementById('admin-login-box');
  const dashboard = document.getElementById('admin-dashboard');
  if (!loginBox || !dashboard) return;

  if (state.isAdminAuthenticated) {
    loginBox.classList.add('hidden');
    dashboard.classList.remove('hidden');
  } else {
    loginBox.classList.remove('hidden');
    dashboard.classList.add('hidden');
  }

  const lessonsAdmin = document.getElementById('admin-lessons-list');
  lessonsAdmin.innerHTML = '';
  state.lessons.forEach(lesson => {
    const row = document.createElement('div');
    row.className = 'admin-row';
    row.innerHTML = `<span><strong>${escapeHTML(lesson.title)}</strong> (${escapeHTML(lesson.category)})</span><button type="button" class="btn btn-ghost" style="color:#dc2626;padding:0.2rem 0.5rem;">Excluir</button>`;
    row.querySelector('button').addEventListener('click', async () => {
      if (confirm(`Remover "${lesson.title}" do site para todos?`)) {
        await db.from('lessons').delete().eq('id', lesson.id);
        await loadCloudData();
        renderAll();
      }
    });
    lessonsAdmin.appendChild(row);
  });

  const matsAdmin = document.getElementById('admin-materials-list');
  if (matsAdmin) {
    matsAdmin.innerHTML = '';
    state.materials.forEach(mat => {
      const row = document.createElement('div');
      row.className = 'admin-row';
      row.innerHTML = `<span><strong>${escapeHTML(mat.title)}</strong> (${escapeHTML(mat.category)})</span><button type="button" class="btn btn-ghost" style="color:#dc2626;padding:0.2rem 0.5rem;">Excluir</button>`;
      row.querySelector('button').addEventListener('click', async () => {
        if (confirm(`Remover material "${mat.title}"?`)) {
          await db.from('materials').delete().eq('id', mat.id);
          await loadCloudData();
          renderAll();
        }
      });
      matsAdmin.appendChild(row);
    });
  }

  const visitorsAdmin = document.getElementById('admin-visitors-list');
  visitorsAdmin.innerHTML = state.users.length === 0 ? '<small class="muted">Nenhuma aluna cadastrada ainda.</small>' : '';
  state.users.forEach(u => {
    const row = document.createElement('div');
    row.className = 'admin-row';
    row.style.flexDirection = 'column';
    row.style.alignItems = 'flex-start';
    row.innerHTML = `<strong>${escapeHTML(u.name)} (CPF: ${escapeHTML(u.cpf)})</strong><small>${escapeHTML(u.city)} • Origem: ${escapeHTML(u.source)} • ${escapeHTML(u.email)}</small>`;
    visitorsAdmin.appendChild(row);
  });

  const respAdmin = document.getElementById('admin-responses-list');
  respAdmin.innerHTML = state.quizAnswers.length === 0 ? '<small class="muted">Nenhuma resposta registrada ainda.</small>' : '';
  state.quizAnswers.forEach(entry => {
    const row = document.createElement('div');
    row.className = 'admin-row';
    row.style.flexDirection = 'column';
    row.style.alignItems = 'flex-start';
    const joinedAnswers = (entry.answers || []).map(a => escapeHTML(a)).join(' | ');
    row.innerHTML = `<strong>${escapeHTML(entry.student)} — ${escapeHTML(entry.lesson_title)}</strong><small>${joinedAnswers}</small>`;
    respAdmin.appendChild(row);
  });
}

function showAuthAlert(msg) {
  const box = document.getElementById('auth-message');
  if (!box) return;
  box.textContent = msg;
  box.classList.remove('hidden');
}

function setupGlobalEvents() {
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.activeMaterialFilter = btn.dataset.filter;
      renderMaterialsPage();
    });
  });

  document.getElementById('close-reader-btn')?.addEventListener('click', () => {
    document.getElementById('material-reader-modal').classList.add('hidden');
  });

  const tabLogin = document.getElementById('tab-btn-login');
  const tabReg = document.getElementById('tab-btn-register');
  const formLogin = document.getElementById('login-form');
  const formReg = document.getElementById('register-form');

  tabLogin?.addEventListener('click', () => {
    tabLogin.classList.add('active');
    tabReg.classList.remove('active');
    formLogin.classList.remove('hidden');
    formReg.classList.add('hidden');
  });

  tabReg?.addEventListener('click', () => {
    tabReg.classList.add('active');
    tabLogin.classList.remove('active');
    formReg.classList.remove('hidden');
    formLogin.classList.add('hidden');
  });

  document.getElementById('reg-cpf')?.addEventListener('input', (e) => {
    e.target.value = maskCPF(e.target.value);
  });

  formReg?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cpfRaw = document.getElementById('reg-cpf').value.replace(/\D/g, '');
    if (cpfRaw.length !== 11) {
      showAuthAlert('Digite um CPF válido com 11 números.');
      return;
    }

    const newUser = {
      name: document.getElementById('reg-name').value.trim(),
      cpf: maskCPF(cpfRaw),
      birth: document.getElementById('reg-birth').value,
      city: document.getElementById('reg-city').value.trim(),
      email: document.getElementById('reg-email').value.trim().toLowerCase(),
      source: document.getElementById('reg-source').value,
      password: document.getElementById('reg-password').value
    };

    const { data, error } = await db
      .from('students')
      .insert([newUser])
      .select('name, cpf, birth, city, email, source')
      .single();

    if (error) {
      showAuthAlert('E-mail ou CPF já cadastrado no sistema.');
      return;
    }

    state.currentUser = data;
    localStorage.setItem('aurora_current_user', JSON.stringify(data));
    window.location.href = 'cursos.html';
  });

  formLogin?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const idInput = document.getElementById('login-identifier').value.trim().toLowerCase();
    const identifier = idInput.includes('@') ? idInput : maskCPF(idInput);
    const pass = document.getElementById('login-password').value;

    const { data, error } = await db.rpc('login_student', {
      p_identifier: identifier,
      p_password: pass
    });

    const student = data && data[0];
    if (error || !student) {
      showAuthAlert('E-mail/CPF ou senha incorretos.');
      return;
    }

    state.currentUser = student;
    localStorage.setItem('aurora_current_user', JSON.stringify(student));
    window.location.href = 'cursos.html';
  });

  document.getElementById('logout-btn')?.addEventListener('click', () => {
    localStorage.removeItem('aurora_current_user');
    window.location.reload();
  });

  const openCert = () => {
    if (!state.currentUser) {
      alert('Faça login ou cadastre seu nome e CPF antes de emitir o certificado.');
      window.location.href = 'login.html';
      return;
    }
    document.getElementById('cert-student-name').textContent = state.currentUser.name;
    document.getElementById('cert-student-cpf').textContent = `CPF: ${state.currentUser.cpf}`;
    document.getElementById('cert-date').textContent = `Emitido em ${new Date().toLocaleDateString('pt-BR')}`;
    document.getElementById('certificate-modal').classList.remove('hidden');
  };
  document.getElementById('hero-cert-btn')?.addEventListener('click', openCert);
  document.getElementById('sidebar-cert-btn')?.addEventListener('click', openCert);
  document.getElementById('close-cert-btn')?.addEventListener('click', () => {
    document.getElementById('certificate-modal').classList.add('hidden');
  });

  document.getElementById('mark-complete-btn')?.addEventListener('click', async () => {
    if (!state.currentUser) {
      alert('Entre na sua conta ou faça um cadastro rápido para salvar seu progresso!');
      window.location.href = 'login.html';
      return;
    }
    if (!state.activeLessonId) return;
    const isDone = state.completedIds.includes(state.activeLessonId);
    if (isDone) {
      await db.from('progress').delete().eq('user_email', state.currentUser.email).eq('lesson_id', state.activeLessonId);
    } else {
      await db.from('progress').insert([{ user_email: state.currentUser.email, lesson_id: state.activeLessonId }]);
    }
    await loadCloudData();
    renderAll();
  });

  document.getElementById('lesson-quiz-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const lesson = state.lessons.find(l => l.id === state.activeLessonId);
    if (!lesson) return;
    const answers = Array.from(e.target.querySelectorAll('input')).map(i => i.value.trim());
    await db.from('quiz_answers').insert([{
      student: state.currentUser ? `${state.currentUser.name} (${state.currentUser.cpf})` : 'Visitante',
      lesson_title: lesson.title,
      answers
    }]);
    e.target.reset();
    const msg = document.getElementById('quiz-feedback-msg');
    msg.textContent = 'Respostas salvas e enviadas para a equipe!';
    setTimeout(() => (msg.textContent = ''), 4000);
  });

  document.getElementById('comment-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.activeLessonId) return;
    const input = document.getElementById('comment-input');
    await db.from('comments').insert([{
      lesson_id: state.activeLessonId,
      author: state.currentUser?.name || 'Aluna Visitante',
      text: input.value.trim(),
      date_str: new Date().toLocaleDateString('pt-BR')
    }]);
    input.value = '';
    await loadCloudData();
    renderCursosPage();
  });

  document.getElementById('feedback-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const type = document.getElementById('fb-type').value;
    await db.from('feedbacks').insert([{
      name: document.getElementById('fb-name').value.trim(),
      type,
      message: document.getElementById('fb-msg').value.trim()
    }]);
    e.target.reset();
    await loadCloudData();
    renderTestimonialsPage();
    alert(type === 'Depoimento' ? 'Depoimento publicado no site para todos!' : 'Sugestão enviada para a equipe!');
  });

  document.getElementById('admin-login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('admin-email-input').value.trim();
    const password = document.getElementById('admin-pin-input').value;

    const { error } = await db.auth.signInWithPassword({ email, password });
    if (error) {
      alert('E-mail ou senha incorretos.');
      return;
    }

    await loadCloudData();
    renderAdminPage();
  });

  document.getElementById('admin-logout-btn')?.addEventListener('click', async () => {
    await db.auth.signOut();
    location.reload();
  });

  document.getElementById('new-lesson-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q1 = document.getElementById('adm-q1').value.trim();
    const q2 = document.getElementById('adm-q2').value.trim();
    await db.from('lessons').insert([{
      title: document.getElementById('adm-title').value.trim(),
      category: document.getElementById('adm-cat').value.trim(),
      video_url: document.getElementById('adm-video').value.trim(),
      content: document.getElementById('adm-text').value.trim(),
      questions: q2 ? [q1, q2] : [q1]
    }]);
    e.target.reset();
    await loadCloudData();
    renderAll();
    alert('Nova videoaula publicada na nuvem para todos!');
  });

  document.getElementById('new-material-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById('publish-material-btn');
    const file1 = document.getElementById('mat-file-1')?.files?.[0] || null;
    const file2 = document.getElementById('mat-file-2')?.files?.[0] || null;

    try {
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Enviando imagens e publicando...';
      }

      const imageUrl1 = await uploadMaterialImage(file1);
      const imageUrl2 = await uploadMaterialImage(file2);

      const { error } = await db.from('materials').insert([{
        title: document.getElementById('mat-title').value.trim(),
        category: document.getElementById('mat-cat').value,
        external_link: document.getElementById('mat-link').value.trim(),
        image_url_1: imageUrl1,
        image_url_2: imageUrl2,
        summary: document.getElementById('mat-summary').value.trim(),
        content: document.getElementById('mat-content').value.trim()
      }]);

      if (error) {
        throw new Error(`Erro ao salvar material: ${error.message}`);
      }

      e.target.reset();
      await loadCloudData();
      renderAll();
      alert('Novo material publicado na nuvem para todos!');
    } catch (err) {
      alert(err.message || 'Erro ao publicar material.');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Publicar Material de Estudo';
      }
    }
  });
}