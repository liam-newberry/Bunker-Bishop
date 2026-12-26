// Turns the official Maia-3 weights (a PyTorch file) into the ONNX file the app runs, with no other software.
// The weights and the network's layout are by the University of Toronto CSSLab (github.com/CSSLab/maia3, AGPL-3.0,
// maia3/models.py). Run by fetch-assets.sh:  node scripts/build-model.mjs maia3-23m-ponder.pt out.onnx
import { readFileSync, writeFileSync } from 'node:fs'

const WIDTH = 512
const HEADS = 16
const GEN = 128 // numbers each head uses to describe how squares relate
const BLOCKS = 8
const TOKENS = 99 // 8 positions x 12 piece kinds, then three clock numbers

const [from, to] = process.argv.slice(2)
if (typeof Float16Array === 'undefined') throw new Error('Needs Node 24 or newer.')

// --- Reading the weights: a zip of plain (stored) files, with the names in a pickle. ---

const zip = readFileSync(from)
const files = new Map()
{
  let end = zip.length - 22
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--
  let at = zip.readUInt32LE(end + 16)
  for (let n = zip.readUInt16LE(end + 10); n > 0; n--) {
    const [method, size, name, extra, comment, local] = [
      zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 24), zip.readUInt16LE(at + 28),
      zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42),
    ]
    if (method !== 0) throw new Error('The weights file is packed in a way this script does not read.')
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
    files.set(zip.toString('utf8', at + 46, at + 46 + name).split('/').slice(1).join('/'), zip.subarray(start, start + size))
    at += 46 + name + extra + comment
  }
}
/** Each tensor's name is followed by the number of the file that holds it. */
const keys = new Map()
{
  const pickle = files.get('data.pkl')
  let name
  for (let i = 0; i < pickle.length - 5; i++) {
    if (pickle[i] !== 0x58) continue // X: a string with its length
    const length = pickle.readUInt32LE(i + 1)
    if (length === 0 || length > 200 || i + 5 + length > pickle.length) continue
    const text = pickle.toString('latin1', i + 5, i + 5 + length)
    if (!/^[\w.]+$/.test(text)) continue
    if (/^\d+$/.test(text)) keys.set(name, text)
    else if (text !== 'storage' && text !== 'cpu') name = text
    i += 4 + length
  }
}
function weights(name, ...shape) {
  const bytes = files.get(`data/${keys.get(name)}`)
  const size = shape.reduce((a, b) => a * b, 1)
  if (bytes?.length !== size * 4) throw new Error(`${name} is missing or not the expected size.`)
  return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length))
}

// --- Writing ONNX, which is a protocol buffer. ---

function varint(n) {
  const out = []
  let left = BigInt.asUintN(64, BigInt(n))
  do {
    out.push(Number(left & 127n) | (left > 127n ? 128 : 0))
    left >>= 7n
  } while (left)
  return Buffer.from(out)
}
const int = (field, value) => Buffer.concat([varint(field << 3), varint(value)])
const bytes = (field, value) => {
  const data = Buffer.isBuffer(value) ? value : Buffer.from(value)
  return Buffer.concat([varint((field << 3) | 2), varint(data.length), data])
}
const float = (field, value) => {
  const data = Buffer.alloc(4)
  data.writeFloatLE(value)
  return Buffer.concat([varint((field << 3) | 5), data])
}
const [FLOAT, INT8, INT64, FLOAT16] = [1, 3, 7, 10]

const nodes = []
const tensors = []
let count = 0

function attribute(name, value) {
  if (Array.isArray(value)) return bytes(5, Buffer.concat([bytes(1, name), ...value.map((v) => int(8, v)), int(20, 7)]))
  if (Number.isInteger(value)) return bytes(5, Buffer.concat([bytes(1, name), int(3, value), int(20, 2)]))
  return bytes(5, Buffer.concat([bytes(1, name), float(2, value), int(20, 1)]))
}
function op(type, inputs, attributes = {}, output = `v${count++}`) {
  nodes.push(bytes(1, Buffer.concat([
    ...inputs.map((i) => bytes(1, i)), ...[output].flat().map((o) => bytes(2, o)), bytes(4, type),
    ...Object.entries(attributes).map(([k, v]) => attribute(k, v)),
  ])))
  return output
}
function tensor(kind, shape, data) {
  const name = `w${count++}`
  const raw = Buffer.from(data.buffer, data.byteOffset, data.byteLength)
  tensors.push(bytes(5, Buffer.concat([...shape.map((d) => int(1, d)), int(2, kind), bytes(8, name), bytes(9, raw)])))
  return name
}
/** Half-size numbers in the file, full size when run. */
const stored = (data, ...shape) => op('Cast', [tensor(FLOAT16, shape, new Float16Array(data))], { to: FLOAT })
const number = (n) => tensor(FLOAT, [], new Float32Array([n]))
const whole = (...list) => tensor(INT64, [list.length], new BigInt64Array(list.map(BigInt)))
const param = (name, ...shape) => stored(weights(name, ...shape), ...shape)
const flip = (data, rows, columns) => Float32Array.from(data, (_, i) => data[(i % rows) * columns + Math.floor(i / rows)])

const add = (a, b) => op('Add', [a, b])
const mul = (a, b) => op('Mul', [a, b])
const matmul = (a, b) => op('MatMul', [a, b])
/** Times a big table of weights, kept as whole numbers from -127 to 127 with a scale for each column: a quarter of the
 *  size and a third of the memory. On 4,000 human moves it did as well as the full numbers. */
function times(x, data, rows, columns) {
  const scales = new Float32Array(columns)
  for (let i = 0; i < data.length; i++) scales[i % columns] = Math.max(scales[i % columns], Math.abs(data[i]) / 127)
  const small = Int8Array.from(data, (v, i) => Math.round(v / (scales[i % columns] || 1)))
  const [level, scale, zero] = op('DynamicQuantizeLinear', [x], {}, [`v${count++}`, `v${count++}`, `v${count++}`])
  const product = op('MatMulInteger', [level, tensor(INT8, [rows, columns], small), zero])
  return mul(op('Cast', [product], { to: FLOAT }), mul(scale, tensor(FLOAT, [columns], scales)))
}
const reshape = (x, ...shape) => op('Reshape', [x, whole(...shape)])
const turn = (x, ...perm) => op('Transpose', [x], { perm })
/** PyTorch keeps a layer's weights the other way around. */
const linear = (x, name, input, output, bias = true) => {
  const product = times(x, flip(weights(`${name}.weight`, output, input), output, input), input, output)
  return bias ? add(product, param(`${name}.bias`, output)) : product
}
const gelu = (x) => op('Gelu', [x])
const layerNorm = (x, name, size) => op('LayerNormalization', [x, param(`${name}.weight`, size), param(`${name}.bias`, size)], { axis: -1, epsilon: 1e-5 })
const last = whole(-1)
const tiny = number(2 ** -23)
const rmsNorm = (x, name) => {
  const mean = op('ReduceMean', [mul(x, x), last], { keepdims: 1 })
  return mul(op('Div', [x, op('Sqrt', [add(mean, tiny)])]), param(`${name}.weight`, WIDTH))
}

// --- The network. ---

const low = param('elo_embedding_low.weight', 1, 128)
const high = param('elo_embedding_high.weight', 1, 128)
const one = number(1)
const rating = (input) => {
  const share = op('Unsqueeze', [op('Div', [op('Clip', [input, number(0), number(5000)]), number(5000)]), last])
  const mixed = add(mul(share, low), mul(op('Sub', [one, share]), high))
  return op('Tile', [reshape(mixed, -1, 1, 128), whole(1, 64, 1)])
}
let x = linear(op('Concat', ['tokens', rating('elo_self'), rating('elo_oppo')], { axis: 2 }), 'token_projection', TOKENS + 256, WIDTH)

const relations = flip(weights('smolgen_shared_weight', 4096, GEN), 4096, GEN)
const size = WIDTH / HEADS
for (let i = 0; i < BLOCKS; i++) {
  const block = `transformer.layers.${i}`
  const attention = `${block}.self_attn`
  let bias = linear(reshape(linear(x, `${attention}.sm1`, WIDTH, 32), -1, 64 * 32), `${attention}.sm2`, 64 * 32, 128)
  bias = gelu(linear(layerNorm(gelu(bias), `${attention}.ln1`, 128), `${attention}.sm3`, 128, HEADS * GEN))
  bias = reshape(times(reshape(layerNorm(bias, `${attention}.ln2`, HEADS * GEN), -1, HEADS, GEN), relations, GEN, 4096), -1, HEADS, 64, 64)

  const all = weights(`${attention}.mha.in_proj_weight`, 3 * WIDTH, WIDTH)
  const [q, k, v] = [0, 1, 2].map((part) => {
    const own = flip(all.subarray(part * WIDTH * WIDTH, (part + 1) * WIDTH * WIDTH), WIDTH, WIDTH)
    return reshape(times(x, own, WIDTH, WIDTH), -1, 64, HEADS, size)
  })
  const scores = mul(matmul(turn(q, 0, 2, 1, 3), turn(k, 0, 2, 3, 1)), number(1 / Math.sqrt(size)))
  const seen = matmul(op('Softmax', [add(scores, bias)], { axis: -1 }), turn(v, 0, 2, 1, 3))
  x = rmsNorm(add(x, linear(reshape(turn(seen, 0, 2, 1, 3), -1, 64, WIDTH), `${attention}.mha.out_proj`, WIDTH, WIDTH, false)), `${block}.norm1`)
  x = rmsNorm(add(x, linear(gelu(linear(x, `${block}.linear1`, WIDTH, 1024)), `${block}.linear2`, 1024, WIDTH)), `${block}.norm2`)
}
x = layerNorm(x, 'transformer.norm', WIDTH)

// Moves: every from-square against every to-square, then the promotions.
const reach = linear(x, 'proj_sq_to', WIDTH, WIDTH, false)
const scores = mul(matmul(linear(x, 'proj_sq_from', WIDTH, WIDTH, false), turn(reach, 0, 2, 1)), number(1 / Math.sqrt(WIDTH)))
const cut = (value, start, end, axis) => op('Slice', [value, whole(start), whole(end), whole(axis)])
const pieces = mul(linear(cut(reach, 56, 64, 1), 'promo_bias_proj', WIDTH, 4, false), number(Math.sqrt(WIDTH)))
const promotions = add(reshape(cut(cut(scores, 48, 56, 1), 56, 64, 2), -1, 8, 8, 1), reshape(pieces, -1, 1, 8, 4))
op('Concat', [reshape(scores, -1, 4096), reshape(promotions, -1, 256)], { axis: 1 }, 'logits_move')

// The result it expects, and how long a person would think.
const whole_board = layerNorm(op('ReduceMean', [x, whole(1)], { keepdims: 0 }), 'last_ln', WIDTH)
for (const [name, choices, output] of [['fc_value', 3, 'logits_value'], ['fc_ponder', 30, 'logits_time']]) {
  op('Identity', [linear(op('Relu', [linear(whole_board, `${name}_hid`, WIDTH, WIDTH)]), name, WIDTH, choices)], {}, output)
}

const value = (field, name, ...shape) => bytes(field, Buffer.concat([bytes(1, name), bytes(2, bytes(1, Buffer.concat([
  int(1, FLOAT), bytes(2, Buffer.concat(shape.map((d) => bytes(1, typeof d === 'number' ? int(1, d) : bytes(2, d))))),
])))]))
const graph = Buffer.concat([
  ...nodes, bytes(2, 'maia3'), ...tensors,
  value(11, 'tokens', 'n', 64, TOKENS), value(11, 'elo_self', 'n'), value(11, 'elo_oppo', 'n'),
  value(12, 'logits_move', 'n', 4352), value(12, 'logits_value', 'n', 3), value(12, 'logits_time', 'n', 30),
])
writeFileSync(to, Buffer.concat([int(1, 9), bytes(2, 'bunker-bishop'), bytes(7, graph), bytes(8, Buffer.concat([bytes(1, ''), int(2, 20)]))]))
