// Everything is drawn locally. No uploads or save identifiers in the card.
const artwork = async name => {
  const img = new Image();
  img.src = new URL('../assets/' + name + '.svg', import.meta.url);
  await img.decode();
  return img;
};

export async function paintCard(match) {
  const [sky, hero, logo, wall, star] = await Promise.all([
    'aurora', match ? (match.defeat ? 'triken-miss' : 'triken-win') : 'triken-rink',
    'rink-logo', 'floe', 'sunstar',
  ].map(artwork));
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#101b48';
  ctx.fillRect(0, 0, 1200, 630);
  ctx.drawImage(sky, 0, -60, 1200, 750);
  ctx.drawImage(hero, 15, 50, 530, 530);
  ctx.drawImage(logo, 490, 72, 670, 203);
  ctx.fillStyle = '#101b48ee';
  ctx.beginPath();
  ctx.roundRect(528, 309, 593, 211, 38);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#8bdcff';
  ctx.stroke();
  ctx.textAlign = 'center';
  const label = (text, y, size, color) => {
    ctx.font = '900 '+size+'px system-ui, sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(text, 825, y, 545);
  };
  if (match) {
    label(match.title, 377, 36, '#ffe685');
    label(match.scores.join('   –   '), 452, 70, '#fff');
    label(match.turn, 496, 26, '#89ffef');
    ctx.drawImage(star, 569, 388, 70, 70);
    ctx.drawImage(star, 1011, 388, 70, 70);
  } else {
    label('壁をずらせ！ 星で止まれ！', 383, 41, '#fff');
    ctx.drawImage(wall, 626, 415, 73, 73);
    ctx.drawImage(star, 952, 415, 73, 73);
    ctx.fillStyle = '#65efd5';
    for (let x=738; x<=907; x+=68) {
      ctx.beginPath();
      ctx.moveTo(x,429); ctx.lineTo(x+23,429); ctx.lineTo(x+44,449);
      ctx.lineTo(x+23,469); ctx.lineTo(x,469); ctx.lineTo(x+21,449);
      ctx.fill();
    }
  }
  return canvas;
}
