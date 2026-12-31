import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import AdmZip from 'adm-zip'

const SCRCPY_VERSION = 'v5.2'

const ENGINE_TARGETS = {
  'win32-x64': {
    url: `https://github.com/Genymobile/scrcpy/releases/download/${SCRCPY_VERSION}/scrcpy-win64-${SCRCPY_VERSION}.zip`,
    sha256: 'f5f70ed1f7fa09577f1b6d79743623bfd52f325c5e4d3c37eec6771d8234e0fa',
    archiveRootPrefix: `scrcpy-win64-${SCRCPY_VERSION}/`,
    requiredFiles: ['scrcpy.exe', 'scrcpy-server', 'adb.exe']
  },
  'win32-arm64': {
    url: `https://github.com/Genymobile/scrcpy/releases/download/${SCRCPY_VERSION}/scrcpy-winarm64-${SCRCPY_VERSION}.zip`,
    sha256: 'c29af4472dc33d1258188de00f576f8237b654a14e32593b04552bfa3b6c97d4',
    archiveRootPrefix: `scrcpy-winarm64-${SCRCPY_VERSION}/`,
    requiredFiles: ['scrcpy.exe', 'scrcpy-server', 'adb.exe']
  }
}

function parseTargetArg() {
  const idx = process.argv.indexOf('--target')
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1]
  }
  return `${process.platform}-${process.arch}`
}

async function computeSha256(filePath) {
  const hash = crypto.createHash('sha256')
  await new Promise((resolve, reject) => {
    const stream = fs.createReadStream(filePath)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('end', resolve)
    stream.on('error', reject)
  })
  return hash.digest('hex').toLowerCase()
}

async function downloadFile(url, destPath) {
  console.log(`[fetch-engine] Downloading ${url} ...`)
  const response = await fetch(url, {
    redirect: 'follow',
    headers: { 'User-Agent': 'MirroDeck-Engine-Fetcher/1.0' }
  })
  if (!response.ok || !response.body) {
    throw new Error(`Failed to download ${url}: HTTP ${response.status} ${response.statusText}`)
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true })
  const out = fs.createWriteStream(destPath)
  await pipeline(Readable.fromWeb(response.body), out)
}

async function main() {
  const target = parseTargetArg()
  const spec = ENGINE_TARGETS[target]
  if (!spec) {
    console.log(
      `[fetch-engine] No bundled archive configured for target "${target}". Please install scrcpy & adb via package manager or configure a custom engine path in MirroDeck Settings.`
    )
    return
  }

  const rootDir = process.cwd()
  const targetDir = path.join(rootDir, 'resources', 'engine', target)
  const manifestPath = path.join(targetDir, 'manifest.json')
  const force = process.argv.includes('--force')

  if (!force && fs.existsSync(manifestPath)) {
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
      const allPresent = spec.requiredFiles.every((f) => fs.existsSync(path.join(targetDir, f)))
      if (
        manifest.version === SCRCPY_VERSION &&
        manifest.sha256 === spec.sha256 &&
        allPresent
      ) {
        console.log(
          `[fetch-engine] scrcpy ${SCRCPY_VERSION} (${target}) already installed and verified.`
        )
        return
      }
    } catch {
      // Re-download if manifest is unreadable
    }
  }

  const cacheDir = path.join(rootDir, 'resources', 'engine', '.cache')
  const zipPath = path.join(cacheDir, `scrcpy-${target}-${SCRCPY_VERSION}.zip`)

  await downloadFile(spec.url, zipPath)

  const actualSha256 = await computeSha256(zipPath)
  if (actualSha256 !== spec.sha256) {
    fs.rmSync(zipPath, { force: true })
    throw new Error(
      `SHA-256 verification failed for ${target}!\nExpected: ${spec.sha256}\nActual:   ${actualSha256}`
    )
  }
  console.log(`[fetch-engine] SHA-256 verified: ${actualSha256}`)

  // Clean existing target directory safely
  if (fs.existsSync(targetDir)) {
    fs.rmSync(targetDir, { recursive: true, force: true })
  }
  fs.mkdirSync(targetDir, { recursive: true })

  const zip = new AdmZip(zipPath)
  const entries = zip.getEntries()
  let extractedCount = 0

  for (const entry of entries) {
    if (entry.isDirectory) continue
    let relPath = entry.entryName.replace(/\\/g, '/')
    if (relPath.startsWith(spec.archiveRootPrefix)) {
      relPath = relPath.slice(spec.archiveRootPrefix.length)
    } else {
      const slashIdx = relPath.indexOf('/')
      if (slashIdx !== -1) relPath = relPath.slice(slashIdx + 1)
    }
    if (!relPath || relPath.includes('..')) continue

    const outPath = path.join(targetDir, relPath)
    fs.mkdirSync(path.dirname(outPath), { recursive: true })
    fs.writeFileSync(outPath, entry.getData())
    extractedCount++
  }

  for (const reqFile of spec.requiredFiles) {
    const reqPath = path.join(targetDir, reqFile)
    if (!fs.existsSync(reqPath)) {
      throw new Error(`Expected file missing after extraction: ${reqPath}`)
    }
  }

  const manifest = {
    engine: 'scrcpy',
    version: SCRCPY_VERSION,
    target,
    sourceUrl: spec.url,
    sha256: actualSha256,
    extractedFiles: extractedCount,
    fetchedAt: new Date().toISOString()
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2))
  fs.rmSync(cacheDir, { recursive: true, force: true })

  console.log(
    `[fetch-engine] Installed scrcpy ${SCRCPY_VERSION} (${extractedCount} files) to ${targetDir}`
  )
}

main().catch((err) => {
  console.error('[fetch-engine] Error:', err)
  process.exit(1)
})
