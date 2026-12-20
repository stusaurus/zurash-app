// Chapter 1 presentation. Follow only the cells and actions that the campaign
// renders. The optional ?art=approved comparison keeps its own motion and layout.
if (!document.documentElement.classList.contains('art-review-approved')) {
  const byId = id => document.getElementById(id);
  const board = byId('board');
  const panel = document.querySelector('.game-panel');
  const viewport = board.parentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const light = navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2;
  if (light) document.documentElement.classList.add('trail-lite');

  let prior;
  function fitBoard() {
    byId('pan-hint').hidden = viewport.scrollWidth <= viewport.clientWidth;
  }
  new ResizeObserver(fitBoard).observe(viewport);

  // Both preparations and slides replace the DOM in a single task. Measure
  // against the *new* cell grid so that scrolling or turning the phone can't
  // shift a slide off its route.
  function animateMove(next) {
    if (!prior || prior.stage !== next.stage || motion.matches || light) return;
    const point = index => board.children[index].getBoundingClientRect();
    const moved = next.moves === prior.moves + 1;
    if (moved) {
      const pawn = board.querySelector('img');
      const start = point(prior.player);
      const end = point(next.player);
      const x = start.left - end.left, y = start.top - end.top;
      // A portal can move the piece off its original line.
      if (!x || !y) {
        pawn.animate([
          { transform: `translate(${x}px,${y}px) scale(1,.91)` },
          { transform: 'translate(0,0) scale(1.08,.94)', offset: .84 },
          { transform: 'none' },
        ], { duration: 220 + Math.hypot(x,y) * .28, easing: 'cubic-bezier(.45,0,.18,1)' });
      }
      if (next.stars < prior.stars) {
        pawn.parentElement.classList.add('collected');
        byId('remaining').animate([{ transform: 'scale(1.5)' }, { transform: 'none' }], { duration: 320 });
      }
    } else if (next.moves === prior.moves && prior.wall && !board.children[prior.wall].matches('.wall')) {
      const target = next.walls.find(i => !prior.walls.includes(i));
      if (target === undefined) return;
      const start = point(prior.wall), end = point(target);
      const cell = board.children[target];
      cell.style.setProperty('--shift-x', (start.x - end.x) + 'px');
      cell.style.setProperty('--shift-y', (start.y - end.y) + 'px');
      cell.classList.add('shifting');
    }
  }

  function updateBoard() {
    const stage = board.dataset.stage;
    const player = board.querySelector('img')?.parentElement.dataset.cell;
    if (!stage || !player) return;
    const columns = getComputedStyle(board).gridTemplateColumns.split(' ').length;
    const rows = board.children.length / columns;
    panel.style.setProperty('--columns', columns);
    board.style.setProperty('--rows', rows);
    panel.classList.toggle('tall-rink', rows >= 8);
    panel.classList.toggle('six-wide', columns === 6);
    board.children[columns - 1].classList.add('top-right');
    board.children[board.children.length - columns].classList.add('bottom-left');
    const next = {
      stage, player, moves: Number(byId('moves').textContent), stars: Number(byId('remaining').textContent),
      wall: board.querySelector('.selected.wall')?.dataset.cell,
      walls: [...board.querySelectorAll('.wall')].map(node => node.dataset.cell),
    };
    for (const cell of board.querySelectorAll('.arrival')) {
      cell.setAttribute('aria-label', cell.getAttribute('aria-label') + '、ここで止まる');
    }
    // The opening lesson highlights the existing direct landing. The cue
    // leaves as soon as the player moves or chooses another preparation.
    if (stage === '1' && !next.moves && board.querySelector('.arrival .star')) {
      byId('focus').textContent = '星をタップ！ 星の上で止まろう';
      for (const cell of board.querySelectorAll('.cell:nth-child(2), .cell:nth-child(3)')) {
        cell.classList.add('first-path');
      }
    }
    // Replace only the generic opening tip. Hints and save warnings always
    // retain their original live announcement.
    const status = byId('message');
    if (status.textContent === '準備を選んで、方向ボタンで滑ろう。') {
      status.textContent = stage === '2'
        ? '雪の結晶をタップして、壁を動かそう。'
        : '最短の手数で星を集めるとクリア！';
    }
    if (prior?.stage !== stage) {
      window.scrollTo(0, 0);
      viewport.scrollLeft = board.children[player].offsetLeft - viewport.clientWidth / 2;
    }
    fitBoard();
    animateMove(next);
    prior = next;
  }
  new MutationObserver(updateBoard).observe(board, { childList: true });
  new MutationObserver(() => {
    prior = null;
    if (!panel.hidden) window.scrollTo(0, 0);
  }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });

  const map = byId('stage-dialog');
  new MutationObserver(() => {
    if (!map.open) return;
    const summary = byId('trail-progress');
    summary.hidden = false;
    summary.textContent = `★  ${map.querySelectorAll('.cleared').length} / ${map.querySelectorAll('[data-go]').length}  クリア`;
    map.querySelector('.current')?.scrollIntoView({ block: 'nearest' });
  }).observe(map, { attributes: true, attributeFilter: ['open'] });

  // Continue through the same home action used by #play-next. It handles
  // incomplete stages, replays and the last stage without a second save path.
  const notice = byId('notice');
  const resume = byId('trail-continue');
  new MutationObserver(() => {
    resume.hidden = !notice.open || byId('notice-kicker').textContent !== 'STAGE CLEAR'
      || byId('notice-rank').hidden || byId('notice-rank').dataset.rank !== 'S';
    if (!resume.hidden) resume.focus({ preventScroll: true });
  }).observe(notice, { attributes: true, attributeFilter: ['open'] });
  resume.addEventListener('click', () => {
    byId('notice-primary').click();
    byId('play-next')?.click();
  });
}
