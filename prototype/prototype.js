(() => {
  const wire = document.querySelector('[data-wire-page]');
  if (!wire) return;
  const controls = [...wire.querySelectorAll('[data-view]')];
  const notes = [...wire.querySelectorAll('[data-note]')];
  const media = window.matchMedia('(min-width: 801px)');
  function sizeNotes() { notes.forEach(note => { note.open = media.matches; }); }
  sizeNotes();
  media.addEventListener('change', sizeNotes);
  function changeMode(view) {
    wire.classList.toggle('wf-preview', view === 'page');
    controls.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
    notes.forEach(note => { note.hidden = view === 'page'; });
    try { sessionStorage.setItem('ala-wf-view', view); } catch {}
  }
  let initial;
  try { initial = sessionStorage.getItem('ala-wf-view'); } catch {}
  changeMode(initial === 'page' ? 'page' : 'review');
  controls.forEach(button => button.addEventListener('click', () => changeMode(button.dataset.view)));
  wire.addEventListener('click', async event => {
    const button = event.target.closest('[data-copy]');
    if (!button) return;
    const content = '模块：' + button.dataset.copy + '\n定位：' + location.href.split('#')[0] + '#' + button.closest('.wf-layout').id + '\n原文／字段：\n建议改为：\n依据／原文链接：\n是否需要运营配置，谁维护：\n认领人／部门：\n中文确认状态：\n设计交付、开发评估及依赖：\n墨西哥西语译文与回校状态：';
    const status = button.parentElement.querySelector('[role=status]');
    try {
      if (!navigator.clipboard?.writeText) throw Error();
      await navigator.clipboard.writeText(content);
      status.textContent = '已复制，可粘贴至飞书。';
    } catch {
      let field = button.parentElement.querySelector('textarea');
      if (!field) { field = document.createElement('textarea'); field.rows = 7; field.setAttribute('aria-label','可复制的反馈格式'); status.after(field); }
      field.value = content; field.focus(); field.select();
      status.textContent = '已选中反馈格式，可手动复制。';
    }
  });
})();
