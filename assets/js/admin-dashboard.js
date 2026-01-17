const logoutBtn = document.getElementById('logoutBtn');
const logoutBtn2 = document.getElementById('logoutBtn2');

async function checkSession(){
  try{
    const res = await fetch('/api/me');
    if(!res.ok){
      window.location.replace('admin.html');
      return;
    }
    const data = await res.json();
    if(!data?.user || data.user.role !== 'admin'){
      window.location.replace('admin.html');
    }
  }catch{
    window.location.replace('admin.html');
  }
}

async function logout(e){
  if(e && typeof e.preventDefault === 'function') e.preventDefault();
  try{ await fetch('/api/logout', { method:'POST' }); }catch{}
  window.location.href = 'index.html';
}

checkSession();
if(logoutBtn){ logoutBtn.addEventListener('click', logout); }
if(logoutBtn2){ logoutBtn2.addEventListener('click', logout); }
