const form = document.getElementById('adminLoginForm');
const statusEl = document.getElementById('loginStatus');

async function login(e){
  e.preventDefault();
  if(!form || !statusEl) return;
  const email = document.getElementById('email')?.value?.trim();
  const password = document.getElementById('password')?.value;
  if(!email || !password){
    statusEl.textContent = 'Email and password are required.';
    return;
  }
  statusEl.textContent = 'Signing in...';
  try{
    const res = await fetch('/api/admin/login',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify({email,password})
    });
    if(!res.ok){
      if(res.status === 403){
        statusEl.textContent = 'You do not have admin permissions.';
        return;
      }
      if(res.status === 409){
        statusEl.textContent = 'Admin is already signed in on another device.';
        return;
      }
      const t = await res.text();
      throw new Error(t || 'Sign in failed');
    }
    statusEl.textContent = 'Signed in successfully';
    setTimeout(()=>{ window.location.href = 'admin-dashboard.html'; }, 600);
  }catch(err){
    statusEl.textContent = 'Error: ' + (err.message || 'Sign in failed');
  }
}

if(form){ form.addEventListener('submit', login); }

