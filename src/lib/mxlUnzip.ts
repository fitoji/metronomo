interface ZipEntryMeta {
  filename: string;
  compressionMethod: number;
  compressedSize: number;
  localHeaderOffset: number;
}

function readUint16Le(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint32Le(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

export function isMxlBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

function findEndOfCentralDirectory(bytes: Uint8Array): number {
  const minOffset = Math.max(0, bytes.length - 65_557);
  for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      return i;
    }
  }
  return -1;
}

function listZipEntries(bytes: Uint8Array): ZipEntryMeta[] {
  const eocd = findEndOfCentralDirectory(bytes);
  if (eocd < 0) {
    throw new Error('Archivo .mxl corrupto (no se encontró el directorio ZIP).');
  }

  const totalEntries = readUint16Le(bytes, eocd + 10);
  const cdOffset = readUint32Le(bytes, eocd + 16);
  const decoder = new TextDecoder('utf-8');
  const entries: ZipEntryMeta[] = [];
  let pos = cdOffset;

  for (let i = 0; i < totalEntries && pos + 46 <= bytes.length; i += 1) {
    const sig = readUint32Le(bytes, pos);
    if (sig !== 0x02014b50) break;

    const compressionMethod = readUint16Le(bytes, pos + 10);
    const compressedSize = readUint32Le(bytes, pos + 20);
    const nameLen = readUint16Le(bytes, pos + 28);
    const extraLen = readUint16Le(bytes, pos + 30);
    const commentLen = readUint16Le(bytes, pos + 32);
    const localHeaderOffset = readUint32Le(bytes, pos + 42);
    const nameStart = pos + 46;
    const filename = decoder.decode(bytes.subarray(nameStart, nameStart + nameLen));

    entries.push({
      filename,
      compressionMethod,
      compressedSize,
      localHeaderOffset,
    });

    pos = nameStart + nameLen + extraLen + commentLen;
  }

  return entries;
}

async function readZipEntryText(bytes: Uint8Array, entry: ZipEntryMeta): Promise<string> {
  const loc = entry.localHeaderOffset;
  if (loc + 30 > bytes.length || readUint32Le(bytes, loc) !== 0x04034b50) {
    throw new Error(`Entrada ZIP inválida en .mxl: ${entry.filename}`);
  }

  const nameLen = readUint16Le(bytes, loc + 26);
  const extraLen = readUint16Le(bytes, loc + 28);
  const dataStart = loc + 30 + nameLen + extraLen;
  const dataEnd = Math.min(bytes.length, dataStart + entry.compressedSize);
  const payload = bytes.subarray(dataStart, dataEnd);

  if (entry.compressionMethod === 0) {
    return new TextDecoder('utf-8').decode(payload);
  }

  if (entry.compressionMethod === 8) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Este navegador no soporta DecompressionStream para archivos .mxl.');
    }
    const copy = new Uint8Array(payload.byteLength);
    copy.set(payload);
    const source = new ReadableStream<BufferSource>({
      start(controller) {
        controller.enqueue(copy);
        controller.close();
      },
    });
    const decompressed = source.pipeThrough(new DecompressionStream('deflate-raw'));
    const reader = decompressed.getReader();
    const chunks: Uint8Array[] = [];
    let totalLen = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      totalLen += value.byteLength;
    }
    const merged = new Uint8Array(totalLen);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new TextDecoder('utf-8').decode(merged);
  }

  throw new Error(`Método de compresión ZIP no soportado (${entry.compressionMethod}).`);
}

/**
 * Extracts the primary MusicXML string from a compressed `.mxl` ZIP container
 * using only native Web Streams (`DecompressionStream('deflate-raw')`), 0 dependencies.
 */
export async function extractMusicXmlFromMxl(
  input: ArrayBuffer | Uint8Array
): Promise<string> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const entries = listZipEntries(bytes);

  const containerEntry = entries.find(
    (e) => e.filename.toLowerCase() === 'meta-inf/container.xml'
  );
  let targetPath: string | null = null;

  if (containerEntry) {
    const containerXml = await readZipEntryText(bytes, containerEntry);
    const match = /full-path\s*=\s*["']([^"']+)["']/i.exec(containerXml);
    if (match?.[1]) {
      targetPath = match[1];
    }
  }

  const scoreEntry =
    (targetPath
      ? entries.find((e) => e.filename === targetPath)
      : undefined) ??
    entries.find(
      (e) =>
        !e.filename.toLowerCase().startsWith('meta-inf/') &&
        /\.(musicxml|xml)$/i.test(e.filename)
    );

  if (!scoreEntry) {
    throw new Error('No se encontró ninguna partitura XML dentro del archivo .mxl.');
  }

  return readZipEntryText(bytes, scoreEntry);
}
