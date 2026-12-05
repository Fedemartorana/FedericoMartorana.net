(() => {
  const gallery = document.querySelector('.survey-gallery');
  const images = [...gallery.querySelectorAll('.sheet-open')];
  const [previous, next] = gallery.querySelectorAll('.survey-controls button');
  let index = 0;
  let start;
  let dragged = false;
  function step(delta) {
    images[index].hidden = true;
    index = (index + delta + images.length) % images.length;
    images[index].hidden = false;
  }
  previous.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  gallery.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    step(event.key === 'ArrowLeft' ? -1 : 1);
  });
  const frame = gallery.querySelector('.survey-frame');
  frame.addEventListener('pointerdown', event => {
    if (!event.isPrimary) return;
    dragged = false;
    start = {x:event.clientX, y:event.clientY, id:event.pointerId};
    event.target.setPointerCapture(event.pointerId);
  });
  frame.addEventListener('pointercancel', () => { start = null; });
  frame.addEventListener('pointerup', event => {
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    start = null;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > 1.4 * Math.abs(dy)) { dragged = true; step(dx < 0 ? 1 : -1); }
  });
  frame.addEventListener('click', e => { if (dragged) { e.preventDefault(); dragged = false; } }, true);
  frame.addEventListener('dragstart', event => event.preventDefault());
})();
