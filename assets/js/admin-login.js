const form = document.getElementById('adminLoginForm');
const statusEl = document.getElementById('loginStatus');

async function login(e) {
  e.preventDefault();
  if (!form || !statusEl) return;

  const email = document.getElementById('admin-email')?.value?.trim();
  const password = document.getElementById('admin-password')?.value;

  if (!email || !password) {
    statusEl.textContent = 'Email and password are required.';
    return;
  }

  statusEl.textContent = 'Signing in...';

  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    if (!res.ok) {
      const t = await res.text();
      throw new Error(t || 'Sign in failed');
    }

    statusEl.textContent = 'Signed in successfully, redirecting...';

    setTimeout(() => {
      window.location.href = '/admin-dashboard.html';
    }, 600);
  } catch (err) {
    statusEl.textContent = 'Error: ' + (err.message || 'Sign in failed');
  }
}

if (form) {
  form.addEventListener('submit', login);
}
