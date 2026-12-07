import gsap from 'gsap';

export function createBackdrop(container, { visuals = [], initial = 0 } = {}) {
  const root = document.createElement('div');
  root.className = 'project-backdrop';
  root.innerHTML = '<div class="project-backdrop-layer"></div><div class="project-backdrop-layer"></div><div class="project-backdrop-wash"></div><div class="project-backdrop-shade"></div>';
  container.prepend(root);
  const layers = [...root.querySelectorAll('.project-backdrop-layer')];
  const wash = root.querySelector('.project-backdrop-wash');
  let front = 0;
  const apply = (layer, visual) => {
    layer.style.backgroundImage = `url("${visual?.backdrop || ''}")`;
    layer.style.setProperty('--backdrop-color', visual?.color || '#2a1612');
  };
  apply(layers[0], visuals[initial]);
  apply(layers[1], visuals[initial]);
  gsap.set(layers[0], { opacity: 1 }); gsap.set(layers[1], { opacity: 0 });
  wash.style.backgroundColor = visuals[initial]?.color || '#2a1612';
  return {
    set(index, { duration = .9 } = {}) {
      const visual = visuals[index];
      if (!visual) return;
      gsap.killTweensOf([...layers, wash]);
      gsap.set(layers[front], { opacity: 1 });
      gsap.set(layers[1 - front], { opacity: 0 });
      const back = 1 - front;
      apply(layers[back], visual);
      gsap.set(layers[back], { opacity: 0, scale: 1.25 });
      gsap.to(layers[front], { opacity: 0, duration, ease: 'none' });
      gsap.to(layers[back], { opacity: 1, duration, ease: 'none' });
      gsap.to(wash, { backgroundColor: visual.color || '#2a1612', duration, ease: 'sine.inOut' });
      front = back;
    },
    destroy() { gsap.killTweensOf([root, ...layers, wash]); root.remove(); },
  };
}
