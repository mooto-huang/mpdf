/**
 * 对比 a.pdf (payeeAccName) 和 d.pdf (dd-d7a48c) 自适应字段的所有属性差异
 */
import {
  PDFDocument, PDFName, PDFDict, PDFArray, PDFString, PDFNumber,
  PDFHexString, PDFStream, PDFRef, decodePDFRawStream
} from 'pdf-lib'
import fs from 'fs'
import zlib from 'node:zlib'

const COMPARISONS = [
  { file: 'example/a.pdf', fieldName: 'payeeAccName', label: 'a.pdf - 专业编辑器生成(正确参考)' },
  { file: 'example/d.pdf', fieldName: 'dd-d7a48c',   label: 'd.pdf - 项目生成(行为不一致)' },
]

// ── Ff 位含义表 (PDF Spec Table 226) ─────────────────
const FF_BITS = {
  1: 'ReadOnly', 2: 'Required', 3: 'NoExport', 13: 'AutoSize(bit13)',
  14: 'Multiline', 15: 'Password',
}

function parseFf(value) {
  const bits = []
  for (let i = 1; i <= 32; i++) {
    if (value & (1 << (i - 1))) {
      const label = FF_BITS[i] || `bit${i}`
      bits.push(`bit${i}(${label})`)
    }
  }
  return bits.length ? bits.join(', ') : '(none)'
}

function resolveRef(obj, ctx) {
  if (obj instanceof PDFRef && ctx) {
    try { return ctx.lookup(obj) } catch { return obj }
  }
  return obj
}

function refStr(ref) {
  try { return ref.toString().replace(/(\d+)\s+(\d+)\s+R/, '$1 $2 R') }
  catch { return String(ref) }
}

// ── 递归收集字段属性（含继承） ────────────────────────
function collectAllProps(dict, ctx) {
  const props = new Map()
  const visited = new Set()
  let current = dict
  while (current instanceof PDFDict) {
    const id = current.toString()
    if (visited.has(id)) break
    visited.add(id)
    for (const [key, value] of current.entries()) {
      const name = key.toString()
      if (!props.has(name)) {
        props.set(name, { value, inherited: current !== dict })
      }
    }
    if (current.has(PDFName.of('Parent'))) {
      current = resolveRef(current.lookup(PDFName.of('Parent')), ctx)
    } else break
  }
  return props
}

// ── 格式化值 ──────────────────────────────────────────
function fmtValue(obj, ctx = null, depth = 0) {
  if (obj === undefined || obj === null) return '<未设置>'
  const tn = obj?.constructor?.name ?? ''
  if (tn === 'PDFBool') return obj.asBoolean() ? 'true' : 'false'
  if (tn === 'PDFNull') return 'null'
  if (obj instanceof PDFRef) return `Ref(${refStr(obj)})`
  if (obj instanceof PDFNumber) return obj.asNumber().toString()
  if (obj instanceof PDFString) {
    try { return obj.asString() } catch { return obj.toString() }
  }
  if (obj instanceof PDFHexString) {
    try {
      const hex = obj.asHex()
      if (hex.startsWith('FEFF')) {
        try { return Buffer.from(hex, 'hex').slice(2).toString('utf16le') } catch {}
      }
      return `<hex: ${hex}>`
    } catch { return obj.toString() }
  }
  if (obj instanceof PDFName) return obj.toString()
  if (obj instanceof PDFStream) return `<stream ~${estimateSize(obj)} bytes>`
  if (obj instanceof PDFArray) {
    if (obj.size() === 0) return '[]'
    const items = []
    for (let i = 0; i < Math.min(obj.size(), 20); i++) {
      items.push(fmtValue(resolveRef(obj.get(i), ctx), ctx, depth + 1))
    }
    const suffix = obj.size() > 20 ? `, ...(${obj.size()} total)` : ''
    if (items.join(', ').length < 100) return `[${items.join(', ')}${suffix}]`
    return `[\n${items.map(s => '    ' + s).join(',\n')}\n  ]`
  }
  if (obj instanceof PDFDict) {
    if (depth > 2) return `<<dict ${[...obj.entries()].length} entries>>`
    const pairs = []
    for (const [k, v] of obj.entries()) {
      const resolved = resolveRef(v, ctx)
      pairs.push(`${k}: ${fmtValue(resolved, ctx, depth + 1)}`)
    }
    if (pairs.length === 0) return '<<>>'
    if (pairs.join(' ').length < 120) return `<< ${pairs.join(' ')} >>`
    return `<<\n${pairs.map(s => '    ' + s).join('\n')}\n  >>`
  }
  try { return obj.toString() } catch { return `<${tn}>` }
}

function estimateSize(stream) {
  try { const c = stream.getContents(); return c ? c.length : '?' } catch { return '?' }
}

// ── 解码外观流 ────────────────────────────────────────
function decodeStreamFull(stream) {
  try {
    try {
      const decoded = decodePDFRawStream(stream)
      return { text: new TextDecoder('latin1').decode(decoded), bytes: decoded }
    } catch {}
    const raw = stream.getContents()
    if (!raw) return { text: '<no contents>', bytes: null }
    const dict = stream.dict
    if (dict && dict.has(PDFName.of('Filter'))) {
      const filter = resolveRef(dict.lookup(PDFName.of('Filter')))
      if (filter.toString() === '/FlateDecode') {
        try {
          const inflated = zlib.inflateSync(raw)
          return { text: new TextDecoder('latin1').decode(inflated), bytes: inflated }
        } catch {
          try {
            const inflated = zlib.inflateRawSync(raw)
            return { text: new TextDecoder('latin1').decode(inflated), bytes: inflated }
          } catch (e) { return { text: `<flate decode failed: ${e.message}>`, bytes: raw } }
        }
      }
      return { text: `<filter=${filter}, raw ${raw.length} bytes>`, bytes: raw }
    }
    return { text: new TextDecoder('latin1').decode(raw), bytes: raw }
  } catch (e) { return { text: `<decode error: ${e.message}>`, bytes: null } }
}

// ── 提取字段的完整属性快照 ────────────────────────────
function extractFieldSnapshot(fieldName, pdfDoc) {
  const ctx = pdfDoc.context
  const form = pdfDoc.getForm()
  const field = form.getField(fieldName)
  const acroField = field.acroField
  const dict = acroField.dict
  const allProps = collectAllProps(dict, ctx)
  const snapshot = {}

  // 辅助：获取属性值
  function getProp(name) {
    if (allProps.has(name)) {
      const { value, inherited } = allProps.get(name)
      return { value: resolveRef(value, ctx), inherited }
    }
    // 检查 Kids
    if (dict.has(PDFName.of('Kids'))) {
      const kids = resolveRef(dict.lookup(PDFName.of('Kids')), ctx)
      if (kids instanceof PDFArray) {
        for (let i = 0; i < kids.size(); i++) {
          const kid = resolveRef(kids.lookup(i), ctx)
          if (kid instanceof PDFDict && kid.has(PDFName.of(name.substring(1)))) {
            return { value: resolveRef(kid.lookup(PDFName.of(name.substring(1))), ctx), inherited: false, fromKid: i }
          }
        }
      }
    }
    return null
  }

  // ── 1. /Ff 标志位 ──
  const ff = getProp('/Ff')
  if (ff) {
    const numVal = ff.value instanceof PDFNumber ? ff.value.asNumber() : parseInt(fmtValue(ff.value, ctx), 10)
    snapshot['/Ff'] = {
      raw: numVal,
      binary: numVal.toString(2).padStart(16, '0'),
      parsed: parseFf(numVal),
      bit13: !!(numVal & 0x1000),
      inherited: ff.inherited,
      fromKid: ff.fromKid,
    }
  } else {
    snapshot['/Ff'] = { raw: 0, binary: '0'.padStart(16, '0'), parsed: '(none)', bit13: false, inherited: false }
  }

  // ── 2. /DA 字符串 ──
  const da = getProp('/DA')
  if (da) {
    const daStr = fmtValue(da.value, ctx)
    let daRawHex = ''
    if (da.value instanceof PDFString) {
      try { daRawHex = [...da.value.asBytes()].map(b => b.toString(16).padStart(2, '0')).join(' ') } catch {}
    } else if (da.value instanceof PDFHexString) {
      daRawHex = da.value.asHex()
    }
    const fontMatch = daStr.match(/\/([A-Za-z0-9_]+)\s+([\d.]+)\s+Tf/)
    const colorMatch = daStr.match(/([\d.]+(?:\s+[\d.]+)*)\s+rg/i)
    snapshot['/DA'] = {
      raw: daStr,
      rawHex: daRawHex,
      font: fontMatch ? fontMatch[1] : null,
      fontSize: fontMatch ? fontMatch[2] : null,
      color: colorMatch ? colorMatch[1] : null,
      inherited: da.inherited,
      fromKid: da.fromKid,
    }
  } else {
    snapshot['/DA'] = { raw: '<未设置>', rawHex: '', font: null, fontSize: null, color: null }
  }

  // ── 3. /FT 字段类型 ──
  const ft = getProp('/FT')
  snapshot['/FT'] = ft ? { value: fmtValue(ft.value, ctx), inherited: ft.inherited } : { value: '<未设置>' }

  // ── 4. /V 值 ──
  const v = getProp('/V')
  snapshot['/V'] = v ? { value: fmtValue(v.value, ctx), inherited: v.inherited } : { value: '<未设置>' }

  // ── 5. /DV 默认值 ──
  const dv = getProp('/DV')
  snapshot['/DV'] = dv ? { value: fmtValue(dv.value, ctx), inherited: dv.inherited } : { value: '<未设置>' }

  // ── 6. /Q 对齐 ──
  const q = getProp('/Q')
  snapshot['/Q'] = q ? { value: fmtValue(q.value, ctx), inherited: q.inherited } : { value: '<未设置>' }

  // ── 7. /Rect 尺寸 ──
  const rect = getProp('/Rect')
  snapshot['/Rect'] = rect ? { value: fmtValue(rect.value, ctx), fromKid: rect.fromKid } : { value: '<未设置>' }

  // ── 8. /MaxLen 最大长度 ──
  const maxLen = getProp('/MaxLen')
  snapshot['/MaxLen'] = maxLen ? { value: fmtValue(maxLen.value, ctx), inherited: maxLen.inherited } : { value: '<未设置>' }

  // ── 9. /DR 默认资源 ──
  const dr = getProp('/DR')
  if (dr) {
    const drVal = dr.value
    if (drVal instanceof PDFDict) {
      const drEntries = {}
      for (const [k, v] of drVal.entries()) {
        const resolved = resolveRef(v, ctx)
        if (resolved instanceof PDFDict) {
          const subEntries = {}
          for (const [sk, sv] of resolved.entries()) {
            const subResolved = resolveRef(sv, ctx)
            if (subResolved instanceof PDFDict) {
              // 深入解析字体字典
              const fontEntries = {}
              for (const [fk, fv] of subResolved.entries()) {
                const fontResolved = resolveRef(fv, ctx)
                if (fontResolved instanceof PDFDict) {
                  const fe = {}
                  for (const [ffk, ffv] of fontResolved.entries()) {
                    fe[ffk.toString()] = fmtValue(resolveRef(ffv, ctx), ctx, 2)
                  }
                  fontEntries[fk.toString()] = { type: 'dict', entries: fe }
                } else {
                  fontEntries[fk.toString()] = fmtValue(fontResolved, ctx, 2)
                }
              }
              subEntries[sk.toString()] = fontEntries
            } else {
              subEntries[sk.toString()] = fmtValue(subResolved, ctx, 2)
            }
          }
          drEntries[k.toString()] = subEntries
        } else {
          drEntries[k.toString()] = fmtValue(resolved, ctx, 1)
        }
      }
      snapshot['/DR'] = { value: drEntries, inherited: dr.inherited }
    } else {
      snapshot['/DR'] = { value: fmtValue(drVal, ctx), inherited: dr.inherited }
    }
  } else {
    snapshot['/DR'] = { value: '<未设置>' }
  }

  // ── 10. /MK 外观特征 ──
  const mk = getProp('/MK')
  if (mk) {
    const mkVal = mk.value
    if (mkVal instanceof PDFDict) {
      const mkEntries = {}
      for (const [k, v] of mkVal.entries()) {
        mkEntries[k.toString()] = fmtValue(resolveRef(v, ctx), ctx)
      }
      snapshot['/MK'] = { value: mkEntries, inherited: mk.inherited, fromKid: mk.fromKid }
    } else {
      snapshot['/MK'] = { value: fmtValue(mkVal, ctx), inherited: mk.inherited }
    }
  } else {
    snapshot['/MK'] = { value: '<未设置>' }
  }

  // ── 11. /BS 边框样式 ──
  const bs = getProp('/BS')
  if (bs) {
    const bsVal = bs.value
    if (bsVal instanceof PDFDict) {
      const bsEntries = {}
      for (const [k, v] of bsVal.entries()) {
        bsEntries[k.toString()] = fmtValue(resolveRef(v, ctx), ctx)
      }
      snapshot['/BS'] = { value: bsEntries, inherited: bs.inherited, fromKid: bs.fromKid }
    } else {
      snapshot['/BS'] = { value: fmtValue(bsVal, ctx), inherited: bs.inherited }
    }
  } else {
    snapshot['/BS'] = { value: '<未设置>' }
  }

  // ── 12. /AP 外观 ──
  const ap = getProp('/AP')
  if (ap) {
    const apVal = ap.value
    if (apVal instanceof PDFDict) {
      const apEntries = {}
      for (const [k, v] of apVal.entries()) {
        const sub = resolveRef(v, ctx)
        if (sub instanceof PDFStream) {
          const { text, bytes } = decodeStreamFull(sub)
          const streamInfo = {
            type: 'stream',
            size: estimateSize(sub),
            content: text,
            contentHex: bytes ? [...bytes].map(b => b.toString(16).padStart(2, '0')).join(' ') : null,
          }
          // 解析 stream dict
          if (sub.dict) {
            streamInfo.dict = {}
            for (const [dk, dv] of sub.dict.entries()) {
              const dvResolved = resolveRef(dv, ctx)
              if (dk.toString() === '/Resources' && dvResolved instanceof PDFDict) {
                const resEntries = {}
                for (const [rk, rv] of dvResolved.entries()) {
                  resEntries[rk.toString()] = fmtValue(resolveRef(rv, ctx), ctx, 2)
                }
                streamInfo.dict[dk.toString()] = resEntries
              } else {
                streamInfo.dict[dk.toString()] = fmtValue(dvResolved, ctx, 1)
              }
            }
          }
          apEntries[k.toString()] = streamInfo
        } else if (sub instanceof PDFDict) {
          // /N 可能是字典
          const subEntries = {}
          for (const [sk, sv] of sub.entries()) {
            const svResolved = resolveRef(sv, ctx)
            if (svResolved instanceof PDFStream) {
              const { text } = decodeStreamFull(svResolved)
              subEntries[sk.toString()] = { type: 'stream', content: text }
            } else {
              subEntries[sk.toString()] = fmtValue(svResolved, ctx, 1)
            }
          }
          apEntries[k.toString()] = subEntries
        } else {
          apEntries[k.toString()] = fmtValue(sub, ctx)
        }
      }
      snapshot['/AP'] = { value: apEntries, inherited: ap.inherited, fromKid: ap.fromKid }
    } else {
      snapshot['/AP'] = { value: fmtValue(apVal, ctx), inherited: ap.inherited }
    }
  } else {
    snapshot['/AP'] = { value: '<未设置>' }
  }

  // ── 13. Kids 结构 ──
  if (dict.has(PDFName.of('Kids'))) {
    const kids = resolveRef(dict.lookup(PDFName.of('Kids')), ctx)
    if (kids instanceof PDFArray) {
      const kidsInfo = []
      for (let i = 0; i < kids.size(); i++) {
        const kid = resolveRef(kids.lookup(i), ctx)
        if (kid instanceof PDFDict) {
          const kidEntries = {}
          for (const [k, v] of kid.entries()) {
            const rk = k.toString()
            if (rk === '/AP') {
              // 简化 AP
              const apResolved = resolveRef(v, ctx)
              if (apResolved instanceof PDFDict) {
                const apInfo = {}
                for (const [ak, av] of apResolved.entries()) {
                  const aResolved = resolveRef(av, ctx)
                  if (aResolved instanceof PDFStream) {
                    const { text } = decodeStreamFull(aResolved)
                    apInfo[ak.toString()] = { content: text, size: estimateSize(aResolved) }
                  } else {
                    apInfo[ak.toString()] = fmtValue(aResolved, ctx)
                  }
                }
                kidEntries['/AP'] = apInfo
              }
            } else if (rk === '/Parent' || rk === '/P') {
              kidEntries[rk] = `Ref(${v instanceof PDFRef ? refStr(v) : '...'})`
            } else {
              kidEntries[rk] = fmtValue(resolveRef(v, ctx), ctx)
            }
          }
          kidsInfo.push(kidEntries)
        }
      }
      snapshot['Kids'] = kidsInfo
    }
  } else {
    snapshot['Kids'] = null
  }

  // ── 14. 所有属性一览 ──
  const allKeys = new Set()
  for (const [name] of allProps) {
    if (name !== '/Parent') allKeys.add(name)
  }
  snapshot['_allKeys'] = [...allKeys].sort()

  return snapshot
}

// ── 对比两个快照并输出 ────────────────────────────────
function compareAndPrint(snapshots) {
  const [a, b] = snapshots

  console.log('\n' + '='.repeat(80))
  console.log('  a.pdf (payeeAccName) vs d.pdf (dd-d7a48c) 属性对比')
  console.log('='.repeat(80))

  // 对比每个属性
  const propNames = [
    '/FT', '/Ff', '/DA', '/V', '/DV', '/Q', '/Rect', '/MaxLen',
    '/DR', '/MK', '/BS', '/AP', 'Kids'
  ]

  const diffs = []

  for (const prop of propNames) {
    const aVal = a[prop]
    const bVal = b[prop]

    console.log(`\n${'─'.repeat(60)}`)
    console.log(`属性: ${prop}`)
    console.log(`${'─'.repeat(60)}`)

    if (prop === '/Ff') {
      console.log(`  a.pdf: raw=${aVal.raw} (${aVal.binary}) bit13=${aVal.bit13}`)
      console.log(`         ${aVal.parsed}${aVal.inherited ? ' [继承]' : ''}`)
      console.log(`  d.pdf: raw=${bVal.raw} (${bVal.binary}) bit13=${bVal.bit13}`)
      console.log(`         ${bVal.parsed}${bVal.inherited ? ' [继承]' : ''}`)
      if (aVal.raw !== bVal.raw) diffs.push({ prop, detail: `Ff: ${aVal.raw} vs ${bVal.raw}` })
    } else if (prop === '/DA') {
      console.log(`  a.pdf: "${aVal.raw}"${aVal.inherited ? ' [继承]' : ''}`)
      console.log(`         font=/${aVal.font}, size=${aVal.fontSize}, color=${aVal.color}`)
      if (aVal.rawHex) console.log(`         rawHex: ${aVal.rawHex}`)
      console.log(`  d.pdf: "${bVal.raw}"${bVal.inherited ? ' [继承]' : ''}`)
      console.log(`         font=/${bVal.font}, size=${bVal.fontSize}, color=${bVal.color}`)
      if (bVal.rawHex) console.log(`         rawHex: ${bVal.rawHex}`)
      if (aVal.raw !== bVal.raw) diffs.push({ prop, detail: `DA: "${aVal.raw}" vs "${bVal.raw}"` })
    } else if (prop === '/AP') {
      console.log(`  a.pdf AP:`)
      console.log(`  ${JSON.stringify(aVal.value, null, 2).split('\n').join('\n  ')}`)
      console.log(`  d.pdf AP:`)
      console.log(`  ${JSON.stringify(bVal.value, null, 2).split('\n').join('\n  ')}`)
      const aStr = JSON.stringify(aVal.value)
      const bStr = JSON.stringify(bVal.value)
      if (aStr !== bStr) diffs.push({ prop, detail: 'AP 内容不同 (详见上方输出)' })
    } else if (prop === '/DR') {
      console.log(`  a.pdf DR:`)
      console.log(`  ${JSON.stringify(aVal.value, null, 2).split('\n').join('\n  ')}`)
      console.log(`  d.pdf DR:`)
      console.log(`  ${JSON.stringify(bVal.value, null, 2).split('\n').join('\n  ')}`)
      const aStr = JSON.stringify(aVal.value)
      const bStr = JSON.stringify(bVal.value)
      if (aStr !== bStr) diffs.push({ prop, detail: 'DR 内容不同 (详见上方输出)' })
    } else if (prop === '/MK' || prop === '/BS') {
      console.log(`  a.pdf: ${JSON.stringify(aVal.value)}${aVal.inherited ? ' [继承]' : ''}`)
      console.log(`  d.pdf: ${JSON.stringify(bVal.value)}${bVal.inherited ? ' [继承]' : ''}`)
      const aStr = JSON.stringify(aVal.value)
      const bStr = JSON.stringify(bVal.value)
      if (aStr !== bStr) diffs.push({ prop, detail: `${prop}: ${aStr} vs ${bStr}` })
    } else if (prop === 'Kids') {
      console.log(`  a.pdf Kids: ${aVal ? JSON.stringify(aVal, null, 2).split('\n').join('\n  ') : '无Kids'}`)
      console.log(`  d.pdf Kids: ${bVal ? JSON.stringify(bVal, null, 2).split('\n').join('\n  ') : '无Kids'}`)
      if (JSON.stringify(aVal) !== JSON.stringify(bVal)) diffs.push({ prop, detail: 'Kids 结构不同' })
    } else {
      const aStr = typeof aVal.value === 'string' ? aVal.value : JSON.stringify(aVal.value)
      const bStr = typeof bVal.value === 'string' ? bVal.value : JSON.stringify(bVal.value)
      const aInh = aVal.inherited ? ' [继承]' : ''
      const bInh = bVal.inherited ? ' [继承]' : ''
      console.log(`  a.pdf: ${aStr}${aInh}`)
      console.log(`  d.pdf: ${bStr}${bInh}`)
      if (aStr !== bStr) diffs.push({ prop, detail: `${prop}: ${aStr} vs ${bStr}` })
    }
  }

  // 所有属性键对比
  console.log(`\n${'─'.repeat(60)}`)
  console.log('所有属性键对比')
  console.log(`${'─'.repeat(60)}`)
  const aKeys = new Set(a._allKeys)
  const bKeys = new Set(b._allKeys)
  const onlyInA = [...aKeys].filter(k => !bKeys.has(k))
  const onlyInB = [...bKeys].filter(k => !aKeys.has(k))
  const common = [...aKeys].filter(k => bKeys.has(k))
  console.log(`  仅在 a.pdf: ${onlyInA.length ? onlyInA.join(', ') : '(无)'}`)
  console.log(`  仅在 d.pdf: ${onlyInB.length ? onlyInB.join(', ') : '(无)'}`)
  console.log(`  共有属性: ${common.join(', ')}`)

  // 差异汇总
  console.log(`\n${'═'.repeat(60)}`)
  console.log('差异汇总')
  console.log(`${'═'.repeat(60)}`)
  if (diffs.length === 0) {
    console.log('  未发现属性差异')
  } else {
    for (let i = 0; i < diffs.length; i++) {
      console.log(`  ${i + 1}. ${diffs[i].prop}: ${diffs[i].detail}`)
    }
  }

  return diffs
}

// ── 主流程 ────────────────────────────────────────────
async function main() {
  const snapshots = []

  for (const { file, fieldName, label } of COMPARISONS) {
    const filePath = new URL(`../${file}`, import.meta.url)
    console.log(`\n加载: ${file} - 字段: ${fieldName} (${label})`)
    const pdfBytes = fs.readFileSync(filePath)
    const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true })

    // 列出所有字段
    const form = pdfDoc.getForm()
    console.log('  表单字段:')
    for (const f of form.getFields()) {
      console.log(`    - ${f.getName()} (${f.constructor.name})`)
    }

    const snapshot = extractFieldSnapshot(fieldName, pdfDoc)
    snapshots.push(snapshot)
  }

  const diffs = compareAndPrint(snapshots)
  return diffs
}

main().catch(err => {
  console.error('脚本执行出错:', err)
  process.exit(1)
})
