import { chromium } from '@playwright/test';

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

async function main() {
  if (!process.env.SEED_STUDENT_PASSWORD || !["localhost","127.0.0.1"].includes(new URL(baseURL).hostname)) throw new Error("Local smoke test requires the private seed environment.");
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const context = await browser.newContext({
    locale: 'fa-IR',
    timezoneId: 'Asia/Tehran',
  });
  const page = await context.newPage();

  const results = [];
  async function check(name, fn) {
    try {
      await fn();
      results.push({ name, status: 'PASS' });
      console.log(`PASS: ${name}`);
    } catch (e) {
      results.push({ name, status: 'FAIL', error: e.message });
      console.log(`FAIL: ${name} — ${e.message}`);
    }
  }

  // 1. Load login page
  await check('Login page loads', async () => {
    await page.goto(baseURL + '/login', { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForSelector('input[name="identifier"]', { timeout: 10000 });
    const title = await page.title();
    if (!title.includes('ورود') && !title.includes('Login')) throw new Error(`Unexpected title: ${title}`);
  });

  // 2. Login as student
  await check('Student login', async () => {
    await page.fill('input[name="identifier"]', '09140000003');
    await page.fill('input[name="password"]', process.env.SEED_STUDENT_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForTimeout(3000);
    const url = page.url();
    if (!url.includes('/student')) throw new Error(`Not redirected to student portal: ${url}`);
  });

  // 3. Dashboard loads
  await check('Student dashboard loads', async () => {
    await page.waitForTimeout(2000);
    const text = await page.textContent('body');
    if (!text || text.length < 10) throw new Error('Dashboard appears empty');
    const hasXP = await page.locator('text=/XP|امتیاز تجربه/').count() > 0;
    const hasCoins = await page.locator('text=/سکه|Coins/').count() > 0;
    if (!hasXP && !hasCoins) throw new Error('Dashboard missing key stats');
  });

  // 4. Navigation - Classes
  await check('Navigation to Classes', async () => {
    await page.click('a:has-text("کلاس‌ها و دوره‌ها"), a:has-text("Classes & courses"), [data-testid="nav-classes"]');
    await page.waitForTimeout(1000);
    const url = page.url();
    if (!url.includes('/student/classes')) throw new Error(`Not on classes page: ${url}`);
  });

  // 5. Navigation to Exams
  await check('Navigation to Exams', async () => {
    await page.click('a:has-text("آزمون‌ها"), a:has-text("Exams")');
    await page.waitForTimeout(1000);
    const url = page.url();
    if (!url.includes('/student/exams')) throw new Error(`Not on exams page: ${url}`);
  });

  // 6. API connectivity - check notifications
  await check('Notification API connectivity', async () => {
    const resp = await page.request.get(baseURL + '/api/v1/notifications');
    if (!resp.ok()) throw new Error(`Notifications API returned ${resp.status()}`);
  });

  // 7. Logout
  await check('Logout', async () => {
    await page.click('a:has-text("داشبورد"), a:has-text("Dashboard")');
    await page.waitForTimeout(1000);
    await page.click('button:has-text("خروج"), button:has-text("Sign out")');
    await page.waitForTimeout(2000);
    const url = page.url();
    if (!url.includes('/login')) throw new Error(`Not redirected to login after logout: ${url}`);
  });

  console.log('\n=== SMOKE TEST RESULTS ===');
  const passed = results.filter(r => r.status === 'PASS').length;
  const failed = results.filter(r => r.status === 'FAIL').length;
  console.log(`Passed: ${passed}, Failed: ${failed}`);
  for (const r of results) {
    console.log(`  ${r.status}: ${r.name}${r.error ? ' — ' + r.error : ''}`);
  }

  await browser.close();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(1); });
