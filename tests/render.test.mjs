import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateSync, crc32 } from 'node:zlib'

function paeth(a, b, c) {
  const p = a + b - c
  const distances = [a, b, c].map(n => Math.abs(n - p))
  return [a, b, c][distances.indexOf(Math.min(...distances))]
}

test('standalone render produces one complete 1024px RGB PNG under 1 MiB', async t => {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const dir = mkdtempSync(join(root, '.render-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const oldDir = process.env.OUTPUT_DIR
  try {
    process.env.OUTPUT_DIR = dir
    await import('../main.ts')
  } finally {
    if (oldDir === undefined) delete process.env.OUTPUT_DIR
    else process.env.OUTPUT_DIR = oldDir
  }
  assert.deepEqual(readdirSync(dir), ['entry.png'])
  const png = readFileSync(join(dir, 'entry.png'))
  assert.ok(png.length < 1024 ** 2)
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  const chunks = {}
  for (let i = 8; i < png.length;) {
    const length = png.readUInt32BE(i)
    const type = png.toString('ascii', i + 4, i + 8)
    const end = i + 8 + length
    assert.equal(crc32(png.subarray(i + 4, end)), png.readUInt32BE(end))
    chunks[type] = png.subarray(i + 8, end)
    i = end + 4
  }
  assert.deepEqual(Object.keys(chunks), ['IHDR', 'IDAT', 'IEND'])
  assert.equal(chunks.IHDR.readUInt32BE(0), 1024)
  assert.equal(chunks.IHDR.readUInt32BE(4), 1024)
  assert.deepEqual([...chunks.IHDR.subarray(8)], [8, 2, 0, 0, 0])

  // Undo row filters before counting actual colors.
  const raw = inflateSync(chunks.IDAT)
  const stride = 1024 * 3
  assert.equal(raw.length, (stride + 1) * 1024)
  let previous = Buffer.alloc(stride)
  const colors = new Set()
  for (let start = 0; start < raw.length; start += stride + 1) {
    const filter = raw[start]
    assert.ok([1, 2, 4].includes(filter))
    const row = raw.subarray(start + 1, start + 1 + stride)
    for (let i = 0; i < stride; i++) {
      const left = row[i - 3] ?? 0
      const up = previous[i]
      row[i] += filter === 1 ? left : filter === 2 ? up : paeth(left, up, previous[i - 3] ?? 0)
    }
    for (let i = 0; i < stride; i += 3) colors.add(row.readUIntBE(i, 3))
    previous = row
  }
  assert.ok(colors.size > 4096, `Only ${colors.size} colors`)
})
