// 얼굴 사진(assets/face)과 무대 미리보기(assets/stage/*_thumb.webp)를 게임 화면에서 뽑는다.
// 쓰는 법: npm start 를 켜 둔 채 node tools/pictures.cjs [주소] [face|stage] (playwright 필요)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), A = path.join(__dirname, '../assets');
(async () => {
  const [, , url = 'http://localhost:8080', only] = process.argv, b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), save = (f, u) => fs.writeFileSync(path.join(A, f), Buffer.from(u.split(',')[1], 'base64'));
  await p.addInitScript(() => { window.requestAnimationFrame = f => { window.__f = f; return 1; }; }); await p.goto(url + '/#debug:0'); await p.waitForFunction(() => window.__f, null, { polling: 200 });
  if (only !== 'stage') for (let i = 0; i < 8; i++) { const [id, u] = await p.evaluate(async i => [__g.ROSTER[i].id, await __g.shot(i, 420)], i); save(`face/${id}.webp`, u); }
  if (only !== 'face') for (let i = 0; i < 4; i++) {
    const [id, u] = await p.evaluate(async i => { const g = __g; await g.setStage(i); g.vs.forEach(v => { v.group.visible = false; }); g.stage.update(.5, g.cam.position, 0, 0); g.cam.fov = 40; g.cam.updateProjectionMatrix(); g.cam.position.set(0, 1.5, 5.6); g.cam.lookAt(0, 2, 0); g.cam.updateMatrixWorld(); g.post.render(g.scene, g.cam, .016, { ex: g.stage.def.ex, tint: g.stage.def.tint, focus: 40, range: 60, time: 1, low: 0, mono: 0 });
      const c = document.createElement('canvas'); c.width = 480; c.height = 270; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(document.querySelector('#view'), 0, 0, 480, 270); return [g.stage.def.id, c.toDataURL('image/webp', .84)]; }, i); save(`stage/${id}_thumb.webp`, u);
  }
  await b.close();
})();
