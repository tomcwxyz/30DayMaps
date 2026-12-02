import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base=process.env.PREVIEW_URL||'http://127.0.0.1:8000';
const browser=await chromium.launch({headless:true});
try{
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#status')?.textContent.includes('33,755'),{},{timeout:60000});
  assert.equal(await page.locator('#weights input').count(),5);
  assert.match(await page.locator('#comparison').innerText(),/0\.895/);
  assert.match(await page.locator('#comparison').innerText(),/2,509/);
  assert.equal(await page.locator('#domain-comparison table tr').count(),6);
  await page.locator('#equal').click();
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('179 of'));
  await page.locator('#agency').click();
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('700 of'));
  await page.locator('#mode').selectOption('domain4');
  assert.equal(await page.locator('#right-title').innerText(),'Agency');
  assert.equal(await page.locator('#left-title').innerText(),'IMD 2025');
  await page.locator('#search').fill('E01032739');
  await page.locator('#matches button').first().click();
  assert.match(await page.locator('#detail').innerText(),/City of London 001F/);
  await page.locator('#reset').click();
  assert.equal(await page.locator('#weights output').first().innerText(),'25.50%');
  if(process.env.REQUIRE_MAP==='1'){
    await page.waitForFunction(()=>document.querySelector('#left canvas')&&document.querySelector('#right canvas'),{},{timeout:90000});
    await page.locator('#mode').selectOption('overlap');
    assert.equal(await page.locator('#right-title').innerText(),'Lowest 10% overlap');
  }
  await page.waitForFunction(()=>document.querySelectorAll('#catalogue-results .index-entry').length===7);
  await page.locator('#catalogue-unit').selectOption('authority');
  assert.equal(await page.locator('#catalogue-results .index-entry').count(),2);
  assert.match(await page.locator('#catalogue-results').innerText(),/Social Fabric Index/);
  await page.locator('#catalogue-unit').selectOption('');
  await page.locator('#catalogue-search').fill('Agency');
  assert.equal(await page.locator('#catalogue-results .index-entry').count(),1);
  await page.locator('#catalogue-search').fill('');
  assert.equal(await page.locator('#catalogue-results .index-entry').count(),7);
  await page.waitForFunction(()=>document.querySelectorAll('#meta-results .meta-result').length===7);
  assert.match(await page.locator('#meta-results').innerText(),/Thriving Places Index/);
  assert.match(await page.locator('#meta-results').innerText(),/Welsh Index of Multiple Deprivation/);
  await page.locator('#meta-blank').click();
  assert.match(await page.locator('#meta-results .meta-result').first().innerText(),/0\.0% – 100\.0%/);
  await page.getByLabel('Good Place Index — Data access',{exact:true}).selectOption('2');
  assert.match(await page.locator('#meta-results .meta-result').first().innerText(),/12\.5% – 100\.0%/);
  await page.locator('#meta-reset').click();
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'Horizontal page overflow at mobile width');
  assert.deepEqual(errors,[]);
  console.log('Real-data browser smoke test passed');
}finally{await browser.close();}
