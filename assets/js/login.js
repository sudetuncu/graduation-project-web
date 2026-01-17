const loginForm = document.getElementById('loginForm');
const loginStatusEl = document.getElementById('loginStatus');

async function login(e) {
  e.preventDefault();
  if (!loginForm || !loginStatusEl) return;

  const email = loginForm.querySelector('[name="email"]')?.value?.trim();
  const password = loginForm.querySelector('[name="password"]')?.value;

  if (!email || !password) {
    loginStatusEl.textContent = 'Email and password are required.';
    return;
  }

  loginStatusEl.textContent = 'Signing in...';

  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    if (!res.ok) {
      const t = await res.text();
      throw new Error(t || 'Sign in failed');
    }

    // Cookie backend'den Set-Cookie ile geliyor, bizim sadece redirect etmemiz yeterli
    const data = await res.json();
    loginStatusEl.textContent = 'Signed in successfully';

    setTimeout(() => {
      const role = data?.role === 'admin' ? 'admin' : 'user';
      window.location.href = role === 'admin' ? 'admin-dashboard.html' : 'user-dashboard.html';
    }, 600);
  } catch (err) {
    loginStatusEl.textContent = 'Error: ' + (err.message || 'Sign in failed');
  }
}

if (loginForm) {
  loginForm.addEventListener('submit', login);
}
