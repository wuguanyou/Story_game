// CI-only real-browser validation. The package is installed outside the workspace.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { mkdir } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const { chromium } = require(join(process.env.V21_BROWSER_DEPS, 'node_modules', 'playwright-core'));
const base = 'http://127.0.0.1:5173/v21-dev.html';
const browser = await chromium.launch({ executablePath: process.env.V21_CHROME, headless: true, args: ['--no-sandbox'] });
const expected = { good: '共生之花', normal: '無菌溫室', bad: '枯萎殆盡' };
const patientNames = { A: '沈霧', B: '夏藤', C: '赤野' };
const out = process.env.RUNNER_TEMP ?? '.';

try {
  for (const target of ['good','normal','bad']) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(12000);
    const button = name => page.getByRole('button', { name, exact: true });
    async function check(view) {
      await page.getByText('階段：' + view.state.phase + '｜Revision：' + view.revision, { exact: true }).waitFor();
      assert.equal(await page.getByTestId('candidate-ap').innerText(), 'AP ' + view.state.ap);
      assert.equal(await page.getByRole('alert').count(), 0);
    }
    async function clickRequest(name, predicate, status = 200) {
      const [response] = await Promise.all([page.waitForResponse(predicate), button(name).click()]);
      assert.equal(response.status(), status, await response.text());
      const data = await response.json();
      await check(data);
      return data;
    }
    const isGame = response => response.url().includes('/api/v21/games');
    const isCommand = response => isGame(response) && response.url().endsWith('/commands') && response.request().method() === 'POST';
    async function command(name, match) {
      const next = await clickRequest(name, isCommand);
      assert.ok(match(next), JSON.stringify(next.state));
      return next;
    }
    async function action(patient, id) {
      await button(patientNames[patient] + '・' + (id === 'coPlan' ? '共同制定療程' : '強制修剪')).click();
      const previous = view.state.ap;
      view = await command('default', next => next.state.ap === previous - 1);
    }
    let view;
    try {
      await page.goto(base);
      view = await clickRequest('建立新局', response => isGame(response) && response.url().endsWith('/games') && response.request().method()==='POST', 201);
      const id = view.id;
      for (let day = 1; day <= 7; day++) {
        assert.equal(view.state.day, day);
        assert.equal(view.state.ap, day === 6 ? 0 : 5);
        view = await command('next', next => next.state.day === day && next.state.phase === (day === 6 ? 'rescue' : 'care'));
        if (day === 1) {
          await page.getByRole('region', { name: '待播放演出' }).waitFor();
          assert.equal(await button('結算並進入下一天').count(), 0);
          if (target === 'good') {
            await page.reload();
            assert.equal(await page.getByRole('textbox', { name: '遊戲 ID' }).inputValue(), id);
            const loaded = await clickRequest('讀取進度', response => isGame(response) && response.url().endsWith('/' + id) && response.request().method() === 'GET');
            assert.equal(loaded.id, id);
            assert.equal(loaded.revision, view.revision);
            await page.getByRole('region', { name: '待播放演出' }).waitFor();
          }
          await button('確認演出，繼續').click();
          await button('結算並進入下一天').waitFor();
        }
        if (day === 6) {
          for (const patient of ['A','B','C']) {
            const choice = target === 'good' ? 'special' : 'ordinary';
            view = await command(choice, next => next.state.rescues.includes(patient));
          }
          view = await command('shutdown', next => next.state.phase === 'crisisComplete');
        } else if (target === 'bad') {
          for (let i = 0; i < 5; i++) await action('A', 'forcedPruning');
        } else {
          for (const patient of ['A','B','C']) await action(patient, 'coPlan');
          const core = ({2:'K1',3:'K2',4:'K3'})[day];
          if (target === 'good' && core) {
            await button('core-' + core).click();
            view = await command('success', next => next.state.cores[core] === true);
          }
        }
        if (day === 1 && target === 'good') {
          const saved = view;
          await page.reload();
          view = await clickRequest('讀取進度', response => isGame(response) && response.url().endsWith('/' + id) && response.request().method() === 'GET');
          assert.equal(view.id, id);
          assert.deepEqual(view.state, saved.state);
          assert.equal(view.revision, saved.revision);
          assert.equal(await button('確認演出，繼續').count(), 0);
        }
        if (day < 7) view = await command('結算並進入下一天', next => next.state.day === day + 1);
      }
      view = await command('提交最終評估', next => next.state.phase === 'finished' && next.state.ending === target);
      await page.getByRole('heading', { name: expected[target], exact: true }).waitFor();
      await page.getByText('人格：ISFJ', { exact: true }).waitFor();
      assert.equal(view.availableCommands.length, 0);
      assert.deepEqual(errors, []);
      console.log('V21_BROWSER_PASS', JSON.stringify({ ending: target, day: view.state.day, revision: view.revision, personality: view.state.personality.result.type, patients: view.state.patients, cores: view.state.cores }));
    } catch (error) {
      await mkdir(join(out, 'v21-browser-failure'), { recursive: true });
      await page.screenshot({ path: join(out, 'v21-browser-failure', target + '.png'), fullPage: true }).catch(() => {});
      console.error('Browser failure:', target, 'page errors:', errors, 'body:', await page.locator('body').innerText().catch(()=>'unavailable'));
      throw error;
    } finally {
      await context.close();
    }
  }
} finally { await browser.close(); }
