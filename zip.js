// ZIP sem compressão: JPEG já é comprimido, então é mais rápido e não perde nada.
const TAB = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc32(b) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = TAB[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export async function criarZip(arquivos) {
  const partes = [], indice = [], d = new Date();
  const hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const dia = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  let pos = 0, tamIndice = 0;
  for (const { nome, blob } of arquivos) {
    const n = new TextEncoder().encode(nome);
    const crc = crc32(new Uint8Array(await blob.arrayBuffer()));
    const comum = new DataView(new ArrayBuffer(26));
    [[0, 20], [2, 0x800], [4, 0], [6, hora], [8, dia]].forEach(([o, v]) => comum.setUint16(o, v, true));
    comum.setUint32(10, crc, true); comum.setUint32(14, blob.size, true); comum.setUint32(18, blob.size, true);
    comum.setUint16(22, n.length, true);
    partes.push(new Uint8Array([80, 75, 3, 4]), comum.buffer, n, blob);
    const fim = new DataView(new ArrayBuffer(14));
    fim.setUint32(10, pos, true);
    indice.push(new Uint8Array([80, 75, 1, 2, 20, 0]), comum.buffer, fim.buffer, n);
    pos += 30 + n.length + blob.size;
    tamIndice += 46 + n.length;
  }
  const f = new DataView(new ArrayBuffer(22));
  f.setUint32(0, 0x06054b50, true);
  f.setUint16(8, arquivos.length, true); f.setUint16(10, arquivos.length, true);
  f.setUint32(12, tamIndice, true); f.setUint32(16, pos, true);
  return new Blob([...partes, ...indice, f.buffer], { type: 'application/zip' });
}
