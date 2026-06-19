const navbar = document.getElementById('navbar');
if (navbar) window.addEventListener('scroll', () => navbar.classList.toggle('scrolled', window.scrollY > 40));
const revealObs = new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
}, { threshold: 0.1 });
document.querySelectorAll('.reveal').forEach(el => revealObs.observe(el));
const toggle = document.getElementById('mobileToggle');
if (toggle) toggle.addEventListener('click', () => {
  const menu = document.getElementById('mobileMenu');
  const open = menu.classList.toggle('open');
  toggle.querySelectorAll('span').forEach((s, i) => {
    s.style.transform = open && i === 0 ? 'rotate(45deg) translate(5px,5px)' : open && i === 2 ? 'rotate(-45deg) translate(5px,-5px)' : '';
    s.style.opacity = open && i === 1 ? '0' : '';
  });
});
document.querySelectorAll('.mobile-link').forEach(l => l.addEventListener('click', () => document.getElementById('mobileMenu')?.classList.remove('open')));
window.addEventListener('scroll', () => {
  const y = window.scrollY;
  document.querySelectorAll('.hero-orb').forEach((orb, i) => { orb.style.transform = `translateY(${y * (i ? -0.08 : 0.12)}px)`; });
});
