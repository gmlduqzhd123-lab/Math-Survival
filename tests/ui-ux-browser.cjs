const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const base = process.env.GAME_URL || 'http://127.0.0.1:4173/Math-Survival/';
const out = 'test-results/ui-ux-browser';
fs.mkdirSync(out, { recursive: true });

(async () => {
  const engines = process.env.ENGINES
    ? process.env.ENGINES.split(',')
    : process.env.CI
      ? ['chromium']
      : ['chromium', 'webkit'];

  for (const engine of engines) {
    const browser = await (engine === 'webkit' ? webkit : chromium).launch({
      headless: true,
      ...(engine === 'chromium' && !process.env.CI ? { channel: 'msedge' } : {})
    });

    try {
      // 1. Desktop flow: Home settings, BGM persistence, Character chips, Teacher tools, Boss HUD, Dash, 2-step hint, Shapes SVG, Results, Popup data-state
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      if (engine === 'chromium') {
        await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
      }
      const p = await ctx.newPage();
      const errors = [];
      p.setDefaultTimeout(10000);
      p.on('pageerror', e => errors.push(e.message));

      await p.goto(base + '?qa=1');
      await p.waitForFunction(() => window.__game);

      // Audio volumes and BGM style reside inside #homeSettings
      assert.equal(await p.locator('#homeSettings #audioVolumes').count(), 1, `${engine}: audioVolumes inside homeSettings`);
      assert.equal(await p.locator('#homeSettings #bgmStyle').count(), 1, `${engine}: bgmStyle inside homeSettings`);

      await p.click('#homeSettings > summary');
      assert(await p.locator('#audioVolumes').isVisible(), `${engine}: audioVolumes visible when settings open`);
      assert(await p.locator('#bgmStyle').isVisible(), `${engine}: bgmStyle visible when settings open`);

      // BGM style switch + reload persistence
      await p.selectOption('#bgmStyle', 'world');
      assert.equal(await p.evaluate(() => __game.bgmStyle), 'world');
      await p.click('.preferences > summary');
      await p.check('#highContrast');
      await p.check('#autoReadQuestion');
      await p.selectOption('#speechRate', '1.1');
      assert.equal(await p.evaluate(() => document.body.classList.contains('high-contrast')), true);
      await p.reload();
      await p.waitForFunction(() => window.__game);
      assert.equal(await p.inputValue('#bgmStyle'), 'world');
      assert.equal(await p.evaluate(() => __game.bgmStyle), 'world');
      assert.equal(await p.evaluate(() => document.body.classList.contains('high-contrast')), true);
      assert.equal(await p.inputValue('#speechRate'), '1.1');
      assert.equal(await p.isChecked('#autoReadQuestion'), true);

      // Turn high-contrast back off for standard screenshot styling, verify quick student switcher
      await p.click('#homeSettings > summary');
      await p.click('.preferences > summary');
      await p.uncheck('#highContrast');
      await p.fill('#studentNo', '7');
      await p.dispatchEvent('#studentNo', 'change');
      await p.fill('#studentNo', '12');
      await p.dispatchEvent('#studentNo', 'change');
      await p.click('#recentStudents [data-student-no="7"]');
      assert.equal(await p.inputValue('#studentNo'), '7');

      // Study presets & mixed units selector
      await p.click('#studyPresets [data-preset="speed10"]');
      assert.equal(await p.inputValue('#mode'), 'explore');
      assert.equal(await p.inputValue('#target'), '10');
      assert.equal(await p.inputValue('#limit'), '300');
      await p.click('#mixedUnitsBox > summary');
      const mixBoxes = p.locator('#mixedUnitList input[type="checkbox"]');
      assert(await mixBoxes.count() >= 2);
      await mixBoxes.nth(0).check();
      await mixBoxes.nth(1).check();
      assert((await p.textContent('#quickSummary')).includes('혼합 2개 단원'));
      await mixBoxes.nth(0).uncheck();
      await mixBoxes.nth(1).uncheck();
      const guardianChip = p.locator('#characterChips .charChip[data-char-chip="guardian"]:not(.locked)');
      assert.equal(await guardianChip.count(), 1, `${engine}: guardian chip available`);
      await guardianChip.click();
      assert.equal(await p.inputValue('#character'), 'guardian');
      assert(await guardianChip.evaluate(el => el.classList.contains('on')));
      const charLabel = await p.evaluate(() => document.querySelector('#character').selectedOptions[0].textContent);
      assert((await p.textContent('#quickSummary')).includes(charLabel), `${engine}: quickSummary updated with character`);

      // Encyclopedia thumbnails & descriptions inside #homeExtras > #homeCollection
      await p.click('#homeExtras > summary');
      await p.click('#homeCollection > summary');
      assert.equal(await p.locator('#dailyCalendar .dailyStamp').count(), 7, `${engine}: 7-day daily calendar rendered`);
      assert(await p.locator('#encyclopedia .catalogEntry .catalogThumb').count() >= 4);
      assert(await p.locator('#encyclopedia .catalogEntry .catalogDesc').count() >= 4);

      // Teacher tools: task URL, clipboard copy button, QR dialog, structured report, student CSV export
      await p.click('#teacherTools > summary');
      await p.click('#createTask');
      await p.waitForFunction(() => document.getElementById('taskURL').value.includes('task='));
      assert.equal(await p.locator('#copyTaskURL').isDisabled(), false);
      assert.equal(await p.locator('#qrTaskURL').isDisabled(), false);

      const taskUrl = await p.inputValue('#taskURL');
      await p.click('#copyTaskURL');
      assert((await p.textContent('#taskStatus')).length > 0);

      await p.click('#qrTaskURL');
      await p.locator('.teacherQRDialog[open]').waitFor({ state: 'visible' });
      assert.equal(await p.locator('.teacherQRDialog .tqrWrap svg').count(), 1);
      await p.click('.teacherQRDialog .tqrClose');
      assert.equal(await p.locator('.teacherQRDialog').count(), 0);

      const sampleRec = {
        schemaVersion: 2,
        sessionId: 'ui-ux-teacher-sample',
        date: '2026-11-24T00:00:00.000Z',
        studentNo: 7,
        config: { grade: 3, mode: 'explore' },
        outcome: 'complete',
        answers: [{ unit: 'g3-add', type: 'add', level: 2, text: '12 + 23 = ?', selected: '12', misconception: 'miss-carry', answer: '35', correct: false }]
      };
      await p.setInputFiles('#classFiles', [{
        name: 'student7.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(sampleRec))
      }]);
      await p.waitForFunction(() => document.querySelector('#classReport .classTable'));
      assert(await p.locator('#classGradeFilter').isVisible(), `${engine}: classGradeFilter visible`);
      assert(await p.locator('#classReport .classMisconceptions').isVisible(), `${engine}: classMisconceptions visible`);
      assert(await p.locator('#classReport .classSummaryCard').isVisible());
      assert(await p.locator('#classReport .weakConceptRow').isVisible());
      assert((await p.textContent('#classReport .classTable')).includes('7번'));
      await p.click('.studentDetailBtn[data-student-key="7번"]');
      assert(await p.locator('#studentDetail').isVisible(), `${engine}: studentDetail visible`);
      assert((await p.textContent('#studentDetail')).includes('12 + 23 = ?'));
      await p.click('.studentDetailBtn[data-student-key="7번"]');
      assert.equal(await p.locator('#studentDetail').isVisible(), false);
      assert.equal(await p.locator('#classPrint').isDisabled(), false);

      const [studentDl] = await Promise.all([
        p.waitForEvent('download'),
        p.click('#studentExport')
      ]);
      assert.equal(studentDl.suggestedFilename(), 'math-survival-class-students.csv');

      // Boss mode + shapes visual + guardian shield + dash cooling + 2-step hint + combo + rewardBanner + retryWrongBtn
      await p.selectOption('#grade', '1');
      await p.selectOption('#domain', 'geometry');
      await p.selectOption('#unit', 'g1-shapes');
      await p.selectOption('#mode', 'boss');
      await p.selectOption('#questionMode', 'orbs');
      await p.locator('#startBtn').evaluate(button=>{
        button.addEventListener('click',()=>{
          // Check the starting shield before combat and automatic skills can change it.
          const shield=__game.state.shield;
          __game.v2.playUI.sync();
          const badge=document.getElementById('compactShield');
          window.guardianStart={shield,visible:!badge.hidden,text:badge.textContent};
        },{once:true});
      });
      await p.click('#startBtn');
      await p.waitForFunction(() => __game.state.running && __game.state.quizActive);

      await p.locator('#bossHUD').waitFor({ state: 'visible' });
      assert.equal(await p.getAttribute('#bossHUD', 'data-shielded'), '1', `${engine}: boss mathShield active`);
      assert.match(await p.textContent('#bossHUD'), /P1\/3/, `${engine}: bossHUD shows phase indicator`);
      await p.waitForFunction(() => (document.getElementById('evolutionTracker')?.textContent || '').includes('진화:'));
      assert.deepEqual(await p.evaluate(()=>window.guardianStart),{shield:2,visible:true,text:'🛡️ 2'});
      assert.equal(await p.locator('#questionVisual svg.qvCompact').count(), 1, `${engine}: shapes qvCompact SVG rendered`);
      assert.equal(await p.locator('#questionVisual svg.qvCompact polygon').count(), 1);

      // Q key during gameplay must NOT quit immediately
      await p.keyboard.press('q');
      assert.equal(await p.evaluate(() => __game.state.running), true, `${engine}: Q key must not quit run`);

      // Merchant popup can be dismissed with Escape
      await p.evaluate(() => {
        const c = __game.v3.content;
        c.interact(c.spawnEvent('merchant'));
      });
      await p.locator('#merchantPopup').waitFor({ state: 'visible' });
      await p.keyboard.press('Escape');
      assert.equal(await p.locator('#merchantPopup').count(), 0, `${engine}: Escape closes merchantPopup`);
      assert.equal(await p.evaluate(() => !__game.state.merchantOpen && !__game.state.paused), true);

      // In-game pause menu audio controls sync with home controls
      await p.click('#pauseBtn');
      await p.locator('#playMenu[open]').waitFor({ state: 'visible' });
      await p.click('#playPreferences > summary');
      assert.equal(await p.inputValue('#menuBgmStyle'), 'world');
      await p.evaluate(() => {
        const mv = document.getElementById('menuMusicVolume');
        mv.value = '0.35';
        mv.dispatchEvent(new Event('input', { bubbles: true }));
      });
      assert.equal(await p.inputValue('#musicVolume'), '0.35');
      await p.selectOption('#menuBgmStyle', 'mp3');
      assert.equal(await p.inputValue('#bgmStyle'), 'mp3');
      assert.equal(await p.isChecked('#menuAutoRead'), true, `${engine}: menuAutoRead synced with home`);
      await p.uncheck('#menuAutoRead');
      assert.equal(await p.isChecked('#autoReadQuestion'), false);
      await p.click('#resumePlay');
      await p.locator('#playMenu[open]').waitFor({ state: 'hidden' });

      // Dash button cooling state
      await p.click('#dashBtn');
      await p.waitForFunction(() => document.getElementById('dashBtn').classList.contains('cooling'));

      // 2-step quickHintBtn without losing focus
      await p.click('#quickHintBtn');
      const hint1 = await p.textContent('#explanation');
      assert(hint1.startsWith('💡 힌트:'), `${engine}: step 1 hint expected, got ${hint1}`);
      await p.click('#quickHintBtn');
      const hint2 = await p.textContent('#explanation');
      assert(hint2.startsWith('💡 풀이:'), `${engine}: step 2 full solution expected, got ${hint2}`);

      // Answer 1 wrong, then 2 right to trigger compactCombo + gold reward + retryWrongBtn
      await p.evaluate(() => {
        const orb = __game.answerOrbs.find(o => !o.correct);
        __game.resolveAnswer(orb);
      });
      await p.evaluate(() => { __game.state.lastQuiz = -1e9; });
      await p.waitForFunction(() => __game.state.quizActive && __game.v2.answers.length === 1);
      await p.evaluate(() => {
        const orb = __game.answerOrbs.find(o => o.correct);
        __game.resolveAnswer(orb);
      });
      await p.evaluate(() => { __game.state.lastQuiz = -1e9; });
      await p.waitForFunction(() => __game.state.quizActive && __game.v2.answers.length === 2);
      await p.evaluate(() => {
        const orb = __game.answerOrbs.find(o => o.correct);
        __game.resolveAnswer(orb);
      });
      await p.waitForFunction(() => {
        const c = document.getElementById('compactCombo');
        return c && !c.hidden && c.textContent.includes('2');
      });

      // Finish run -> verify rewardBanner, domainResult progress, retryWrongBtn
      await p.evaluate(() => __game.endGame(true));
      await p.locator('#gameOverPanel:not(.hidden)').waitFor({ state: 'visible' });
      assert(await p.locator('#learningReport .rewardBanner').isVisible(), `${engine}: rewardBanner visible`);
      assert(await p.locator('#learningReport .domainResult progress').count() >= 1);
      assert(await p.locator('#learningReport .misconceptionBox').isVisible(), `${engine}: misconceptionBox visible`);
      assert(await p.locator('#retryWrongBtn').isVisible(), `${engine}: retryWrongBtn visible`);

      await p.screenshot({ path: `${out}/${engine}-results.png` });

      // Keyboard arrow navigation works inside #gameOverPanel
      await p.keyboard.press('ArrowDown');
      assert.equal(await p.evaluate(() => document.getElementById('gameOverPanel').contains(document.activeElement)), true, `${engine}: arrow focus inside gameOverPanel`);

      // Clicking #retryWrongBtn immediately launches explore mode on the missed unit
      await p.click('#retryWrongBtn');
      await p.waitForFunction(() => __game.state.running && __game.v2.config.mode === 'explore' && __game.v2.config.unit === 'g1-shapes');

      // Return to home, verify #masteryDashboard quick practice button, then test #mathPopup number keys
      await p.click('#pauseBtn');
      await require('./leave-adventure.cjs')(p);
      if (!await p.locator('#homeExtras').evaluate(e => e.open)) await p.click('#homeExtras > summary');
      if (!await p.locator('#recordManager').evaluate(e => e.open)) await p.click('#recordManager > summary');
      assert(await p.locator('#learningTrend .streakStrip').isVisible(), `${engine}: streakStrip visible`);
      assert(await p.locator('#masteryDashboard .masteryCard').count() >= 1, `${engine}: masteryDashboard populated`);
      await p.click('#masteryDashboard .practiceUnitBtn');
      await p.waitForFunction(() => __game.state.running && __game.v2.config.mode === 'explore');

      await p.click('#pauseBtn');
      await require('./leave-adventure.cjs')(p);
      await require('./home-settings.cjs')(p);
      await p.selectOption('#mode', 'survival');
      await p.selectOption('#questionMode', 'popup');
      await p.click('#startBtn');
      await p.locator('#mathPopup').waitFor({ state: 'visible' });

      await p.click('#popupHint');
      assert.equal((await p.textContent('#popupHint')).trim(), '💡 풀이 보기');
      assert((await p.textContent('#popupExplain')).startsWith('💡 힌트:'));
      await p.click('#popupHint');
      assert((await p.textContent('#popupExplain')).startsWith('💡 풀이:'));

      const wrongIdx = await p.evaluate(() => {
        const ans = __game.state.problem.answer;
        return [...document.querySelectorAll('#popupOptions button')].findIndex(b => !__game.v2.isCorrect(b.textContent, ans));
      });
      await p.keyboard.press(String(wrongIdx + 1));
      assert.equal(await p.locator('#popupOptions button[data-state="correct"]').count(), 1);
      assert.equal(await p.locator('#popupOptions button[data-state="wrong"]').count(), 1);
      await p.click('#popupContinue');
      assert.equal(await p.locator('#mathPopup').isVisible(), false);

      // Verify shared ?task= URL banner shows concrete assignment details + update status banner
      await p.goto(taskUrl + '&qa=1');
      await p.waitForFunction(() => window.__game);
      assert.match(await p.textContent('#taskStatus'), /📌 선생님 과제 · \d+학년/);
      await p.evaluate(() => window.dispatchEvent(new Event('math-game-update-ready')));
      assert(await p.locator('#appStatusBanner').isVisible(), `${engine}: update banner visible`);
      assert(await p.locator('#reloadUpdateBtn').isVisible());

      assert.deepEqual(errors, [], `${engine}: unexpected pageerror`);
      await ctx.close();

      // 2. Upright phone flow: #rotateHomeBtn escapes rotate guard safely
      const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      await mCtx.addInitScript(() => localStorage.setItem('math-survival.ui.v1', JSON.stringify({ landscapeOnly: true })));
      const mp = await mCtx.newPage();
      const mErrors = [];
      mp.setDefaultTimeout(10000);
      mp.on('pageerror', e => mErrors.push(e.message));
      await mp.goto(base + '?qa=1');
      await mp.waitForFunction(() => window.__game);
      await mp.locator('#startBtn').tap();
      await mp.locator('#rotateGuard[open]').waitFor({ state: 'visible' });
      await mp.screenshot({ path: `${out}/${engine}-rotate-guard.png` });
      await mp.locator('#rotateHomeBtn').tap();
      await mp.waitForFunction(() => {
        const g = document.getElementById('rotateGuard');
        const sp = document.getElementById('startPanel');
        return (!g || !g.open) && sp && !sp.classList.contains('hidden');
      });
      assert(await mp.locator('#continueBox').isVisible(), `${engine}: saved continueBox visible after rotateHomeBtn`);
      assert((await mp.textContent('#continueInfo')).includes('체력'), `${engine}: continueInfo includes HP`);
      assert.deepEqual(mErrors, [], `${engine}: unexpected mobile pageerror`);
      await mCtx.close();

      console.log(`PASS ui-ux-browser ${engine}`);
    } finally {
      await browser.close();
    }
  }
})().catch(e => {
  console.error(e);
  process.exit(1);
});
