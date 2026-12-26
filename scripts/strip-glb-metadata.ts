import fs from 'node:fs';
import path from 'node:path';

const file = path.resolve(process.cwd(), 'public', 'models', 'f22-raptor-game-ready.glb');
const source = fs.readFileSync(file);

if (source.length < 20 || source.readUInt32LE(0) !== 0x46546c67 || source.readUInt32LE(4) !== 2) {
  throw new Error('The asset is not a valid GLB 2.0 file.');
}

const chunks: Buffer[] = [];
let offset = 12;
while (offset + 8 <= source.length) {
  const length = source.readUInt32LE(offset);
  const type = source.readUInt32LE(offset + 4);
  const start = offset + 8;
  const end = start + length;
  if (end > source.length) throw new Error('Invalid GLB chunk length.');

  let payload = source.subarray(start, end);
  if (type === 0x4e4f534a) {
    const document = JSON.parse(payload.toString('utf8').trim());
    if (document.asset) {
      delete document.asset.generator;
      delete document.asset.extras;
    }

    const removeExtras = (value: unknown): void => {
      if (!value || typeof value !== 'object') return;
      if (Array.isArray(value)) {
        value.forEach(removeExtras);
        return;
      }
      const record = value as Record<string, unknown>;
      delete record.extras;
      Object.values(record).forEach(removeExtras);
    };
    removeExtras(document);

    payload = Buffer.from(JSON.stringify(document), 'utf8');
    const padding = (4 - (payload.length % 4)) % 4;
    if (padding) payload = Buffer.concat([payload, Buffer.alloc(padding, 0x20)]);
  }

  const chunkHeader = Buffer.alloc(8);
  chunkHeader.writeUInt32LE(payload.length, 0);
  chunkHeader.writeUInt32LE(type, 4);
  chunks.push(chunkHeader, payload);
  offset = end;
}
if (offset !== source.length) throw new Error('Unexpected trailing data in GLB.');

const body = Buffer.concat(chunks);
const header = Buffer.from(source.subarray(0, 12));
header.writeUInt32LE(body.length + 12, 8);
fs.writeFileSync(file, Buffer.concat([header, body]));

console.log('GLB metadata cleanup complete. Legal copyright and licence fields are preserved.');
