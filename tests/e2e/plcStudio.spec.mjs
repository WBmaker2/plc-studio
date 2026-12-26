import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const PORT = Number(process.env.E2E_PORT ?? 4185);
const URL = `http://127.0.0.1:${PORT}/`;

function startPreviewServer() {
  return spawn(
    process.execPath,
    ['./node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort'],
    {
      cwd: process.cwd(),
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Preview server did not start in time');
}

const server = startPreviewServer();
let browser;

try {
  await waitForServer(URL);
  const launchOpts = { headless: true };
  if (process.env.CHROME_EXECUTABLE_PATH) {
    launchOpts.executablePath = process.env.CHROME_EXECUTABLE_PATH;
  }
  browser = await chromium.launch(launchOpts);

  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto(URL, { waitUntil: 'networkidle' });

  // 1) Header KPIs (Gyeongbuk 15h preset, 5/6 training credit, 84.2%)
  const headerText = await page.locator('header').innerText();
  if (!headerText.includes('경북교육청 15h') || !headerText.includes('84.2%')) {
    throw new Error(`Header mismatch: ${headerText}`);
  }
  console.log('✓ Header Gyeongbuk preset & KPIs');

  // 2) Tab 2: MemberHoursCard & 6_출석부_이수현황.hwpx download
  await page.getByRole('tab', { name: /월별 활동록 타임라인/ }).click();
  await page.getByText('회원별 누적 이수시간').waitFor({ state: 'visible', timeout: 5000 });
  const [attDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /6_출석부_이수현황\.hwpx/ }).click(),
  ]);
  if (!attDownload.suggestedFilename().startsWith('6_직무연수_출석부_이수현황_')) {
    throw new Error(`Unexpected attendance hwpx: ${attDownload.suggestedFilename()}`);
  }
  console.log(`✓ Tab 2 attendance sheet download (${attDownload.suggestedFilename()})`);

  // 3) Tab 3: Pre-Audit score card + Lecturer 8.8% tax calculator + Refreshment alert
  await page.getByRole('tab', { name: /영수증 OCR & 예산 정산/ }).click();
  await page.getByText('정산 반려 사전 감사 점수').waitFor({ state: 'visible', timeout: 5000 });
  const lecturerRow = page.locator('tbody tr', {
    has: page.locator('input[value*="외부강사"]'),
  });
  await lecturerRow.getByRole('button', { name: '세부 품목 열기' }).click();
  await page.getByText('외부강사 기타소득 원천징수(8.8%)').waitFor({ state: 'visible', timeout: 3000 });
  console.log('✓ Tab 3 Pre-Audit score card & Lecturer 8.8% tax card');

  // 4) Tab 4: 16:9 Presentation Deck modal + slide nav + .pptx button
  await page.getByRole('tab', { name: /연말 결과보고서 스튜디오/ }).click();
  await page.getByRole('button', { name: /성과 발표 슬라이드/ }).click();
  const deckDialog = page.locator('dialog[open]');
  await deckDialog.waitFor({ state: 'visible', timeout: 5000 });
  await deckDialog.getByRole('button', { name: '다음 슬라이드' }).click();
  await deckDialog.getByText('연간 운영 실적 및 총평').waitFor({ state: 'visible', timeout: 3000 });
  const [pptxDownload] = await Promise.all([
    page.waitForEvent('download'),
    deckDialog.getByRole('button', { name: /파워포인트\(\.pptx\) 다운로드/ }).click(),
  ]);
  if (!pptxDownload.suggestedFilename().endsWith('.pptx')) {
    throw new Error(`Unexpected pptx file: ${pptxDownload.suggestedFilename()}`);
  }
  await deckDialog.getByRole('button', { name: '닫기' }).click();
  console.log(`✓ Tab 4 16:9 Presentation modal & .pptx export (${pptxDownload.suggestedFilename()})`);

  // 5) Tab 5: School Coordinator Hub & 학교_총괄_취합보고서.hwpx download
  await page.getByRole('tab', { name: /연구부 통합 취합/ }).click();
  await page.getByText('연구부 학교 전체 전학공 통합 취합 허브').waitFor({ state: 'visible', timeout: 5000 });
  const [schoolHwpx] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /학교_총괄_취합보고서\.hwpx/ }).click(),
  ]);
  if (!schoolHwpx.suggestedFilename().startsWith('학교_전학공_총괄_취합보고서_')) {
    throw new Error(`Unexpected school summary hwpx: ${schoolHwpx.suggestedFilename()}`);
  }
  console.log(`✓ Tab 5 School Coordinator Hub & summary .hwpx (${schoolHwpx.suggestedFilename()})`);

  // 6) 6종 .hwpx ZIP download
  const [zipDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('header').getByRole('button', { name: /6종 \.hwpx ZIP/ }).click(),
  ]);
  if (!zipDownload.suggestedFilename().endsWith('_6종패키지.zip')) {
    throw new Error(`Unexpected 6-doc ZIP: ${zipDownload.suggestedFilename()}`);
  }
  console.log(`✓ 6종 .hwpx ZIP download (${zipDownload.suggestedFilename()})`);

  // 7) Shared PC API key non-persistence checkbox verification
  await page.locator('header').getByRole('button', { name: /^API 키/ }).click();
  const settingsDialog = page.locator('dialog[open]');
  await settingsDialog.waitFor({ state: 'visible', timeout: 3000 });
  await settingsDialog.locator('input[name="geminiApiKey"]').fill('AIzaSyTestSharedPcKey123');
  await settingsDialog.locator('input[name="doNotPersistApiKey"]').check();
  await settingsDialog.getByRole('button', { name: '임시 적용' }).click();
  const storedKey = await page.evaluate(() =>
    window.localStorage.getItem('plc-studio-gemini-api-key'),
  );
  if (storedKey !== null) {
    throw new Error(`Expected localStorage key to be null on shared PC mode, got: ${storedKey}`);
  }
  await settingsDialog.getByRole('button', { name: '닫기' }).click();
  const headerAfterTempKey = await page.locator('header').innerText();
  if (!headerAfterTempKey.includes('API 키 (임시)')) {
    throw new Error(`Expected 'API 키 (임시)' in header, got: ${headerAfterTempKey}`);
  }
  console.log('✓ Shared PC API key non-persistence mode verified');

  if (consoleErrors.length > 0 || pageErrors.length > 0) {
    throw new Error(`Errors detected: ${JSON.stringify({ consoleErrors, pageErrors })}`);
  }
  console.log('✓ Zero console errors and zero page errors');
} finally {
  if (browser) {
    await browser.close();
  }
  server.kill('SIGTERM');
}
