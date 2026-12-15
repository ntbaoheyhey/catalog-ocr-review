import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'

// One canonical URL in this project's own subdirectory. No analytics or visitor data.
const root = 'https://ntbaoheyhey.github.io/catalog-ocr-review/'
const files = ["index.html", "results/catalog.csv", "results/labels.jsonl"]
const key = readFileSync(join(process.env.RUNNER_TEMP,'indexnow'),'utf8')
if (!/^[a-f0-9]{40}$/.test(key)) throw new Error('Invalid project verification file')
const keyLocation = root + key + '.txt'
async function matches(url, expected) {
  try {
    const response = await fetch(url,{redirect:'error',signal:AbortSignal.timeout(8000)})
    return response.ok && Buffer.from(await response.arrayBuffer()).equals(expected)
  } catch {
    return false
  }
}
async function ready() {
  if (!await matches(keyLocation,Buffer.from(key))) return false
  for (const file of files) {
    if (!await matches(file==='index.html'?root:root+file,readFileSync(join('site',file)))) return false
  }
  return true
}
let verified=false
for (const seconds of [0,6,15,30,55]) {
  if (seconds) await pause(seconds*1000)
  if (await ready()) { verified=true; break }
}
if (!verified) throw new Error('The deployed files differ or are not ready. No submission made.')
const response = await fetch('https://api.indexnow.org/indexnow',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
  headers:{'Content-Type':'application/json; charset=utf-8'},
  body:JSON.stringify({host:new URL(root).hostname,key,keyLocation,urlList:[root]})
})
console.log('IndexNow receipt for one public URL, HTTP '+response.status)
if (![200,202].includes(response.status)) throw new Error('IndexNow returned a non-acceptance status')
