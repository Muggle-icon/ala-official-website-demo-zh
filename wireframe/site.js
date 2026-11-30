const toggle=document.querySelector('.menu-toggle');
if(toggle){
  toggle.hidden=false;
  const close=()=>{toggle.setAttribute('aria-expanded','false');toggle.textContent='菜单';};
  toggle.addEventListener('click',()=>{const next=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(next));toggle.textContent=next?'关闭菜单':'菜单';});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&toggle.getAttribute('aria-expanded')==='true'){close();toggle.focus();}});
  matchMedia('(min-width:901px)').addEventListener('change',close);
}
