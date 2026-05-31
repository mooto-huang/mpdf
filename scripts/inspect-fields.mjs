import { PDFDocument, PDFName, PDFDict, PDFArray, PDFString, PDFNumber, PDFHexString, PDFStream, PDFRef, decodePDFRawStream } from 'pdf-lib'
import fs from 'fs'
import zlib from 'node:zlib'

// ── 字段定义 ──────────────────────────────────────────
const FIELDS = [
  {
    file: 'example/a.pdf',
    fields: [
      { name: 'payeeAccName',  label: '自适应字体 - 正确参考' },
    ],
  },
  {
    file: 'example/c.pdf',
    fields: [
      { name: 'ddd-40220a', label: '自适应字体 - 有问题' },
    ],
  },
]

// ── Ff 位含义表 (PDF Spec Table 226) ─────────────────
const FF_BITS = {
  1:  'ReadOnly',
  2:  'Required',
  3:  'NoExport',
  13: 'AutoSize (bit13)',
  14: 'Multiline',
  15: 'Password',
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

// ── 辅助函数 ──────────────────────────────────────────
function refStr(ref) {
  try {
    const s = ref.toString()
    return s.replace(/(\d+)\s+(\d+)\s+R/, '$1 $2 R')
  } catch { return String(ref) }
}

function resolveRef(obj, ctx) {
  if (obj instanceof PDFRef && ctx) {
    try { return ctx.lookup(obj) } catch { return obj }
  }
  return obj
}

// ── 简洁格式化（不深度解析引用） ──────────────────────
function fmt(obj, ctx = null) {
  if (obj === undefined || obj === null) return '<未设置>'
  const tn = obj?.constructor?.name ?? ''

  if (tn === 'PDFBool')   return obj.asBoolean() ? 'true' : 'false'
  if (tn === 'PDFNull')   return 'null'
  if (obj instanceof PDFRef)   return `Ref(${refStr(obj)})`
  if (obj instanceof PDFNumber) return obj.asNumber().toString()
  if (obj instanceof PDFString) {
    try {
      const s = obj.asString()
      // 检查是否是 DA 字符串（含字体设置指令）
      return s
    } catch { return obj.toString() }
  }
  if (obj instanceof PDFHexString) {
    try {
      // 尝试解码为 UTF-16BE 文本
      const hex = obj.asHex()
      if (hex.startsWith('FEFF')) {
        try {
          const buf = Buffer.from(hex, 'hex')
          return `${buf.slice(2).toString('utf16le')}`
        } catch {}
      }
      return `<hex: ${hex}>`
    } catch { return obj.toString() }
  }
  if (obj instanceof PDFName)  return obj.toString()
  if (obj instanceof PDFStream) return `<stream ~${estimateSize(obj)} bytes>`

  if (obj instanceof PDFArray) {
    if (obj.size() === 0) return '[]'
    const items = []
    for (let i = 0; i < Math.min(obj.size(), 20); i++) {
      items.push(fmt(resolveRef(obj.get(i), ctx), ctx))
    }
    const suffix = obj.size() > 20 ? `, ...(${obj.size()} total)` : ''
    if (items.join(', ').length < 100) return `[${items.join(', ')}${suffix}]`
    return `[\n${items.map(s => '    ' + s).join(',\n')}\n  ]`
  }

  if (obj instanceof PDFDict) {
    const entries = obj.entries()
    const pairs = []
    for (const [k, v] of entries) {
      const resolved = resolveRef(v, ctx)
      // 对字典内的值，不递归解析引用，只显示 Ref 编号或基本值
      if (resolved instanceof PDFDict || resolved instanceof PDFArray) {
        pairs.push(`${k}: <${resolved.constructor.name}>`)
      } else {
        pairs.push(`${k}: ${fmt(resolved, ctx)}`)
      }
    }
    if (pairs.length === 0) return '<<>>'
    if (pairs.join(' ').length < 100) return `<< ${pairs.join(' ')} >>`
    return `<<\n${pairs.map(s => '    ' + s).join('\n')}\n  >>`
  }

  try { return obj.toString() } catch { return `<${tn}>` }
}

function estimateSize(stream) {
  try {
    const c = stream.getContents()
    return c ? c.length : '?'
  } catch { return '?' }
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

    const entries = current.entries()
    for (const [key, value] of entries) {
      const name = key.toString()
      if (!props.has(name)) {
        props.set(name, { value, inherited: current !== dict })
      }
    }

    if (current.has(PDFName.of('Parent'))) {
      current = resolveRef(current.lookup(PDFName.of('Parent')), ctx)
    } else {
      break
    }
  }
  return props
}

// ── Hex dump 辅助 ────────────────────────────────────
function hexDump(buf, maxBytes = 512) {
  const lines = []
  const len = Math.min(buf.length, maxBytes)
  for (let i = 0; i < len; i += 16) {
    const slice = buf.slice(i, Math.min(i + 16, len))
    const hex = [...slice].map(b => b.toString(16).padStart(2, '0')).join(' ')
    const ascii = [...slice].map(b => (b >= 0x20 && b < 0x7f) ? String.fromCharCode(b) : '.').join('')
    lines.push(`  ${i.toString(16).padStart(4, '0')}  ${hex.padEnd(47)}  |${ascii}|`)
  }
  if (buf.length > maxBytes) {
    lines.push(`  ... (${buf.length} bytes total, showing first ${maxBytes})`)
  }
  return lines.join('\n')
}

// ── 解码外观流内容，返回 { text, bytes } ─────────────
function decodeStreamFull(stream) {
  try {
    // 方法 1: 用 pdf-lib 解码
    try {
      const decoded = decodePDFRawStream(stream)
      return { text: new TextDecoder('latin1').decode(decoded), bytes: decoded }
    } catch {}

    // 方法 2: 手动处理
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
          } catch (e) {
            return { text: `<flate decode failed: ${e.message}, raw ${raw.length} bytes>`, bytes: raw }
          }
        }
      }
      return { text: `<filter=${filter}, raw ${raw.length} bytes>`, bytes: raw }
    }
    return { text: new TextDecoder('latin1').decode(raw), bytes: raw }
  } catch (e) {
    return { text: `<decode error: ${e.message}>`, bytes: null }
  }
}

function decodeStream(stream) {
  return decodeStreamFull(stream).text
}

// ── 打印 AP 外观 ──────────────────────────────────────
function printAP(apValue, indent, ctx) {
  // 解析引用
  const ap = resolveRef(apValue, ctx)
  if (!(ap instanceof PDFDict)) {
    console.log(`${indent}${fmt(ap, ctx)}`)
    return
  }

  for (const sk of ['/N', '/R', '/D']) {
    const pdfKey = PDFName.of(sk.substring(1))
    if (!ap.has(pdfKey)) continue

    let sub = resolveRef(ap.lookup(pdfKey), ctx)

    if (sub instanceof PDFStream) {
      console.log(`${indent}${sk}: <stream ${estimateSize(sub)} bytes>`)
      // 打印流字典元数据
      const sDict = sub.dict
      if (sDict) {
        const metaKeys = ['/Length', '/Filter', '/Subtype', '/BBox', '/Resources', '/Type']
        console.log(`${indent}${sk} stream dict:`)
        for (const mk of metaKeys) {
          if (sDict.has(PDFName.of(mk.substring(1)))) {
            const mv = resolveRef(sDict.lookup(PDFName.of(mk.substring(1))), ctx)
            console.log(`${indent}  ${mk}: ${fmt(mv, ctx)}`)
          }
        }
      }
      const { text: content, bytes } = decodeStreamFull(sub)
      console.log(`${indent}${sk} stream content (text):`)
      for (const line of content.split('\n')) {
        console.log(`${indent}  ${line}`)
      }
      // Hex dump
      if (bytes && bytes.length > 0) {
        console.log(`${indent}${sk} stream content (hex dump, ${bytes.length} bytes):`)
        console.log(hexDump(bytes))
      } else {
        console.log(`${indent}${sk} stream content (hex dump): <no bytes available>`)
      }
    } else if (sub instanceof PDFDict) {
      // /N 可能是字典（含多个 stream，key 为 appearance state name）
      console.log(`${indent}${sk}: <<dict with ${[...sub.entries()].length} entries>>`)
      for (const [k, v] of sub.entries()) {
        const resolved = resolveRef(v, ctx)
        if (resolved instanceof PDFStream) {
          console.log(`${indent}  ${k.toString()}: <stream ${estimateSize(resolved)} bytes>`)
          const content = decodeStream(resolved)
          console.log(`${indent}  ${k.toString()} stream content:`)
          for (const line of content.split('\n')) {
            console.log(`${indent}    ${line}`)
          }
        } else {
          console.log(`${indent}  ${k.toString()}: ${fmt(resolved, ctx)}`)
        }
      }
    } else {
      console.log(`${indent}${sk}: ${fmt(sub, ctx)}`)
    }
  }
}

// ── 从 Kids Widget 中查找属性 ──────────────────────────
function findInKids(dict, keyName, ctx) {
  if (!dict.has(PDFName.of('Kids'))) return null
  const kids = resolveRef(dict.lookup(PDFName.of('Kids')), ctx)
  if (!(kids instanceof PDFArray)) return null
  for (let i = 0; i < kids.size(); i++) {
    const kid = resolveRef(kids.lookup(i), ctx)
    if (kid instanceof PDFDict) {
      const propKey = PDFName.of(keyName.substring(1))
      if (kid.has(propKey)) return kid.lookup(propKey)
    }
  }
  return null
}

function printAPFromKids(dict, ctx) {
  if (!dict.has(PDFName.of('Kids'))) return
  const kids = resolveRef(dict.lookup(PDFName.of('Kids')), ctx)
  if (!(kids instanceof PDFArray)) return
  for (let i = 0; i < kids.size(); i++) {
    const kid = resolveRef(kids.lookup(i), ctx)
    if (kid instanceof PDFDict && kid.has(PDFName.of('AP'))) {
      console.log(`  Kids[${i}] /AP:`)
      printAP(kid.lookup(PDFName.of('AP')), '    ', ctx)
    }
  }
}

// ── 打印 Kids Widget 完整信息 ─────────────────────────
function printKidsDetails(dict, ctx) {
  if (!dict.has(PDFName.of('Kids'))) return
  const kids = resolveRef(dict.lookup(PDFName.of('Kids')), ctx)
  if (!(kids instanceof PDFArray)) return
  console.log(`\n--- Kids Widget 详细信息 ---`)
  for (let i = 0; i < kids.size(); i++) {
    const kid = resolveRef(kids.lookup(i), ctx)
    if (kid instanceof PDFDict) {
      console.log(`  Kids[${i}]:`)
      const entries = kid.entries()
      for (const [k, v] of entries) {
        const rk = k.toString()
        const resolved = resolveRef(v, ctx)
        // /AP 特殊处理
        if (rk === '/AP') {
          console.log(`    /AP:`)
          printAP(v, '      ', ctx)
        }
        // /P 和 /Parent 跳过（太深）
        else if (rk === '/P' || rk === '/Parent') {
          console.log(`    ${rk}: Ref(${v instanceof PDFRef ? refStr(v) : '...'})`)
        }
        else {
          console.log(`    ${rk}: ${fmt(resolved, ctx)}`)
        }
      }
    }
  }
}

// ── 打印单个字段信息 ──────────────────────────────────
function printFieldInfo(fieldName, label, form, pdfDoc) {
  const ctx = pdfDoc.context

  console.log(`========================================`)
  console.log(`字段: ${fieldName} (${label})`)
  console.log(`========================================`)

  let field
  try {
    field = form.getField(fieldName)
  } catch {
    console.log(`  <字段不存在>\n`)
    return
  }

  const acroField = field.acroField
  const dict = acroField.dict

  // 收集所有属性（含继承）
  const allProps = collectAllProps(dict, ctx)

  // 优先打印关键属性
  const priorityKeys = ['/FT', '/T', '/Ff', '/DA', '/V', '/DV', '/Q', '/Rect', '/MaxLen', '/DR', '/AP']
  const printed = new Set()

  for (const key of priorityKeys) {
    const propName = key

    if (allProps.has(propName)) {
      const { value, inherited } = allProps.get(propName)
      const inhTag = inherited ? ' [继承]' : ''
      printed.add(propName)
      const resolved = resolveRef(value, ctx)

      if (key === '/Ff') {
        const numVal = resolved instanceof PDFNumber ? resolved.asNumber() : parseInt(fmt(resolved, ctx), 10)
        console.log(`${key}: ${numVal} (binary: ${numVal.toString(2).padStart(16, '0')})`)
        console.log(`  解析: ${parseFf(numVal)}`)
        console.log(`  bit13 (autoSize/0x1000): ${(numVal & 0x1000) ? '1 ★ YES' : '0'}${inhTag}`)
      } else if (key === '/DA') {
        const daStr = fmt(resolved, ctx)
        console.log(`${key}: ${daStr}${inhTag}`)
        // DA 原始字节分析
        if (resolved instanceof PDFString) {
          try {
            const rawBytes = resolved.asBytes()
            console.log(`  /DA raw bytes (${rawBytes.length}): [${[...rawBytes].map(b => b.toString(16).padStart(2, '0')).join(' ')}]`)
            console.log(`  /DA as Latin-1: ${new TextDecoder('latin1').decode(rawBytes)}`)
          } catch {}
        } else if (resolved instanceof PDFHexString) {
          console.log(`  /DA is PDFHexString! raw hex: ${resolved.asHex()}`)
        }
        // DA 解析
        const daText = daStr
        const fontMatch = daText.match(/\/([A-Za-z0-9_]+)\s+(\d+(?:\.\d+)?)\s+Tf/)
        if (fontMatch) {
          console.log(`  DA解析: font=/${fontMatch[1]}, size=${fontMatch[2]} Tf`)
        }
        const colorMatch = daText.match(/([\d.]+(?:\s+[\d.]+)*)\s+rg/i)
        if (colorMatch) {
          console.log(`  DA解析: color=${colorMatch[1]} rg`)
        }
      } else if (key === '/AP') {
        console.log(`${key}:${inhTag}`)
        printAP(value, '  ', ctx)
      } else {
        console.log(`${key}: ${fmt(resolved, ctx)}${inhTag}`)
      }
    } else {
      // 属性不在字段字典，检查 Kids
      if (key === '/AP') {
        console.log(`${key}: <不在字段字典> - 检查 Kids Widget:`)
        printAPFromKids(dict, ctx)
      } else if (key === '/Rect') {
        const rectFromKids = findInKids(dict, '/Rect', ctx)
        if (rectFromKids) {
          console.log(`${key}: ${fmt(rectFromKids, ctx)} [来自 Kids]`)
        } else {
          console.log(`${key}: <未设置>`)
        }
      } else if (key === '/Ff') {
        console.log(`${key}: <未设置> (默认 0, bit13=0)`)
      } else {
        console.log(`${key}: <未设置>`)
      }
    }
  }

  // 打印其他属性
  const others = []
  for (const [name, { value, inherited }] of allProps) {
    if (!printed.has(name) && name !== '/Parent') {
      others.push({ name, value, inherited })
    }
  }

  if (others.length > 0) {
    console.log(`\n--- 字段字典其他键 ---`)
    for (const { name, value, inherited } of others) {
      const inhTag = inherited ? ' [继承]' : ''
      const resolved = resolveRef(value, ctx)
      // 跳过深度解析大型对象
      if (resolved instanceof PDFDict) {
        console.log(`${name}: <<dict ${[...resolved.entries()].length} entries>>${inhTag}`)
      } else if (resolved instanceof PDFArray && resolved.size() > 5) {
        console.log(`${name}: [array ${resolved.size()} items]${inhTag}`)
      } else {
        console.log(`${name}: ${fmt(resolved, ctx)}${inhTag}`)
      }
    }
  }

  // 如果有 Kids，打印 Widget 详细信息
  if (dict.has(PDFName.of('Kids'))) {
    printKidsDetails(dict, ctx)
  }

  console.log('')
}

// ── 主流程 ────────────────────────────────────────────
async function main() {
  for (const { file, fields } of FIELDS) {
    const filePath = new URL(`../${file}`, import.meta.url)
    console.log(`\n${'='.repeat(60)}`)
    console.log(`文件: ${file}`)
    console.log(`${'='.repeat(60)}\n`)

    const pdfBytes = fs.readFileSync(filePath)
    const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true })
    const form = pdfDoc.getForm()

    // 打印表单所有字段名
    console.log('表单中所有字段:')
    for (const f of form.getFields()) {
      console.log(`  - ${f.getName()} (${f.constructor.name})`)
    }
    console.log('')

    for (const { name, label } of fields) {
      printFieldInfo(name, label, form, pdfDoc)
    }
  }
}

main().catch(err => {
  console.error('脚本执行出错:', err)
  process.exit(1)
})
