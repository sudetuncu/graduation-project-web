const registerForm = document.getElementById('registerForm');
const registerStatusEl = document.getElementById('registerStatus');

function validateEmail(email){
  return /.+@.+\..+/.test(email);
}

async function register(e){
  e.preventDefault();
  if(!registerForm || !registerStatusEl) return;
  const name = registerForm.querySelector('[name="name"]')?.value?.trim();
  const email = registerForm.querySelector('[name="email"]')?.value?.trim();
  const password = registerForm.querySelector('[name="password"]')?.value;
  const confirm = registerForm.querySelector('[name="confirm"]')?.value;

  if(!name || !email || !password || !confirm){
    registerStatusEl.textContent = 'All fields are required.';
    return;
  }
  if(!validateEmail(email)){
    registerStatusEl.textContent = 'Enter a valid email address.';
    return;
  }
  if(password.length < 8){
    registerStatusEl.textContent = 'Password must be at least 8 characters.';
    return;
  }
  if(password !== confirm){
    registerStatusEl.textContent = 'Passwords do not match.';
    return;
  }
  registerStatusEl.textContent = 'Creating account...';
  try{
    const res = await fetch('/api/register',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify({name,email,password})
    });
    if(!res.ok){
      const t = await res.text();
      throw new Error(t || 'Sign up failed');
    }
    registerStatusEl.textContent = 'Sign up successful. You can now sign in.';
    setTimeout(()=>{ window.location.href = 'login.html'; }, 800);
  }catch(err){
    registerStatusEl.textContent = 'Error: ' + (err.message || 'Sign up failed');
  }
}

if(registerForm){ registerForm.addEventListener('submit', register); }
