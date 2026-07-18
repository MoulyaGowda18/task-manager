(function () {
  const API = '/api';
  let token = localStorage.getItem('tm_token');
  let currentUser = JSON.parse(localStorage.getItem('tm_user') || 'null');
  let tasks = [];
  let socket = null;
  let editingTaskId = null;

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  // ---------- API helper ----------
  async function api(path, options = {}) {
    const res = await fetch(API + path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Something went wrong.');
    return data;
  }

  function showToast(msg) {
    const toast = $('#toast');
    toast.textContent = msg;
    toast.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.add('hidden'), 2200);
  }

  // ---------- Auth view wiring ----------
  $$('.auth-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      $$('.auth-tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      const isLogin = tab.dataset.tab === 'login';
      $('#login-form').classList.toggle('hidden', !isLogin);
      $('#register-form').classList.toggle('hidden', isLogin);
    });
  });

  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = new FormData(e.target);
    $('#login-error').textContent = '';
    try {
      const data = await api('/auth/login', {
        method: 'POST',
        body: { email: form.get('email'), password: form.get('password') },
      });
      onAuthSuccess(data);
    } catch (err) {
      $('#login-error').textContent = err.message;
    }
  });

  $('#register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = new FormData(e.target);
    $('#register-error').textContent = '';
    try {
      const data = await api('/auth/register', {
        method: 'POST',
        body: {
          name: form.get('name'),
          email: form.get('email'),
          password: form.get('password'),
        },
      });
      onAuthSuccess(data);
    } catch (err) {
      $('#register-error').textContent = err.message;
    }
  });

  function onAuthSuccess(data) {
    token = data.token;
    currentUser = data.user;
    localStorage.setItem('tm_token', token);
    localStorage.setItem('tm_user', JSON.stringify(currentUser));
    enterApp();
  }

  $('#logout-btn').addEventListener('click', () => {
    token = null;
    currentUser = null;
    localStorage.removeItem('tm_token');
    localStorage.removeItem('tm_user');
    if (socket) socket.disconnect();
    $('#app-view').classList.add('hidden');
    $('#auth-view').classList.remove('hidden');
  });

  // ---------- App view ----------
  function enterApp() {
    $('#auth-view').classList.add('hidden');
    $('#app-view').classList.remove('hidden');
    $('#user-name').textContent = currentUser.name;
    connectSocket();
    loadTasks();
  }

  function connectSocket() {
    socket = io({ auth: { token } });

    socket.on('connect', () => {
      $('#sync-dot').className = 'sync-dot live';
      $('#sync-label').textContent = 'live';
    });
    socket.on('disconnect', () => {
      $('#sync-dot').className = 'sync-dot off';
      $('#sync-label').textContent = 'offline';
    });
    socket.on('connect_error', () => {
      $('#sync-dot').className = 'sync-dot off';
      $('#sync-label').textContent = 'offline';
    });

    socket.on('task:created', (task) => {
      if (!tasks.find((t) => t.id === task.id)) {
        tasks.push(task);
        render();
      }
    });
    socket.on('task:updated', (task) => {
      const idx = tasks.findIndex((t) => t.id === task.id);
      if (idx >= 0) tasks[idx] = task;
      else tasks.push(task);
      render();
    });
    socket.on('task:deleted', ({ id }) => {
      tasks = tasks.filter((t) => t.id !== id);
      render();
    });
  }

  async function loadTasks() {
    try {
      const data = await api('/tasks');
      tasks = data.tasks;
      render();
    } catch (err) {
      showToast(err.message);
    }
  }

  // ---------- Filtering ----------
  let searchTerm = '';
  let priorityFilter = '';

  $('#search-input').addEventListener('input', (e) => {
    searchTerm = e.target.value.toLowerCase();
    render();
  });
  $('#priority-filter').addEventListener('change', (e) => {
    priorityFilter = e.target.value;
    render();
  });

  function filteredTasks() {
    return tasks.filter((t) => {
      const matchesSearch =
        !searchTerm ||
        t.title.toLowerCase().includes(searchTerm) ||
        (t.description || '').toLowerCase().includes(searchTerm);
      const matchesPriority = !priorityFilter || t.priority === priorityFilter;
      return matchesSearch && matchesPriority;
    });
  }

  // ---------- Rendering ----------
  function fmtDate(d) {
    if (!d) return '';
    const date = new Date(d + 'T00:00:00');
    if (isNaN(date)) return '';
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function render() {
    const groups = { todo: [], 'in-progress': [], done: [] };
    filteredTasks().forEach((t) => groups[t.status]?.push(t));

    ['todo', 'in-progress', 'done'].forEach((status) => {
      const list = $(`#list-${status}`);
      const items = groups[status];
      $(`#count-${status}`).textContent = items.length;

      if (items.length === 0) {
        list.innerHTML = `<div class="empty-hint">Nothing here yet</div>`;
        return;
      }

      list.innerHTML = items
        .map(
          (t) => `
        <div class="task-card" data-id="${t.id}" data-priority="${t.priority}">
          <div class="task-card-title">${escapeHtml(t.title)}</div>
          ${t.description ? `<div class="task-card-desc">${escapeHtml(t.description)}</div>` : ''}
          <div class="task-card-meta">
            <span class="badge badge-${t.priority}">${t.priority}</span>
            ${t.due_date ? `<span>· due ${fmtDate(t.due_date)}</span>` : ''}
          </div>
        </div>`
        )
        .join('');
    });

    $$('.task-card').forEach((card) => {
      card.addEventListener('click', () => openModal(Number(card.dataset.id)));
    });
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // ---------- Modal / task form ----------
  const modal = $('#task-modal');
  const taskForm = $('#task-form');

  $('#new-task-btn').addEventListener('click', () => openModal(null));
  $('#modal-close').addEventListener('click', closeModal);
  $('#cancel-task-btn').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  function openModal(id) {
    editingTaskId = id;
    taskForm.reset();
    if (id) {
      const task = tasks.find((t) => t.id === id);
      $('#modal-title').textContent = 'Edit task';
      $('#delete-task-btn').classList.remove('hidden');
      taskForm.title.value = task.title;
      taskForm.description.value = task.description || '';
      taskForm.status.value = task.status;
      taskForm.priority.value = task.priority;
      taskForm.due_date.value = task.due_date || '';
    } else {
      $('#modal-title').textContent = 'New task';
      $('#delete-task-btn').classList.add('hidden');
    }
    modal.classList.remove('hidden');
    taskForm.title.focus();
  }

  function closeModal() {
    modal.classList.add('hidden');
    editingTaskId = null;
  }

  taskForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = new FormData(taskForm);
    const payload = {
      title: form.get('title'),
      description: form.get('description'),
      status: form.get('status'),
      priority: form.get('priority'),
      due_date: form.get('due_date') || null,
    };
    try {
      if (editingTaskId) {
        const data = await api(`/tasks/${editingTaskId}`, { method: 'PUT', body: payload });
        const idx = tasks.findIndex((t) => t.id === editingTaskId);
        if (idx >= 0) tasks[idx] = data.task;
        showToast('Task updated');
      } else {
        const data = await api('/tasks', { method: 'POST', body: payload });
        tasks.push(data.task);
        showToast('Task created');
      }
      render();
      closeModal();
    } catch (err) {
      showToast(err.message);
    }
  });

  $('#delete-task-btn').addEventListener('click', async () => {
    if (!editingTaskId) return;
    if (!confirm('Delete this task? This cannot be undone.')) return;
    try {
      await api(`/tasks/${editingTaskId}`, { method: 'DELETE' });
      tasks = tasks.filter((t) => t.id !== editingTaskId);
      render();
      closeModal();
      showToast('Task deleted');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeModal();
  });

  // ---------- Boot ----------
  if (token && currentUser) {
    enterApp();
  }
})();
