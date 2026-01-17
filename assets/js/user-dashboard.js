const userNameEl = document.getElementById('userName');
const logoutBtn = document.getElementById('logoutBtn');
const logoutBtn2 = document.getElementById('logoutBtn2');

async function checkSession(){
  try{
    const res = await fetch('/api/me');
    if(!res.ok){
      window.location.replace('login.html');
      return;
    }
    const data = await res.json();
    if(userNameEl && data?.user){
      // Prefer showing the user's name; fall back to email if name is missing
        const rawName = data.user.full_name || data.user.name || data.user.firstName || data.user.first_name || '';
        const display = rawName
          ? rawName
            .split(/\s+/)
            .map(p => p.charAt(0).toUpperCase() + p.slice(1))
            .join(' ')
          : data.user.email || 'user';
        userNameEl.textContent = display;
    }
  }catch{
    window.location.replace('login.html');
  }
}

async function logout(){
  try{ await fetch('/api/logout', { method:'POST' }); }catch{}
  window.location.href = 'index.html';
}

checkSession();
if(logoutBtn) logoutBtn.addEventListener('click', logout);
if(logoutBtn2) logoutBtn2.addEventListener('click', logout);
