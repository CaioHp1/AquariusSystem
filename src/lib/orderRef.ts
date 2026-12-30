import crypto from "node:crypto";

function getKey(): Buffer {
  const secret =
    process.env.JWT_SECRET ||
    "aquarius-system-fallback-secret-configure-env-in-production";
  return crypto.createHash("sha256").update(secret).digest().subarray(0, 16);
}

/**
 * Gera uma referência opaca (sem expor o número sequencial do pedido na URL).
 */
export function encodePedidoRef(pedidoId: number): string {
  const key = getKey();
  const payload = Buffer.alloc(8);
  payload.writeUInt32BE(pedidoId, 0);
  // Checksum de integridade (4 bytes)
  const mac = crypto
    .createHmac("sha256", key)
    .update(payload.subarray(0, 4))
    .digest();
  mac.copy(payload, 4, 0, 4);

  const iv = crypto.createHash("md5").update(key).digest();
  const cipher = crypto.createCipheriv("aes-128-ctr", key, iv);
  const encrypted = Buffer.concat([cipher.update(payload), cipher.final()]);
  return encrypted.toString("hex");
}

export function decodePedidoRef(ref: string): number | null {
  const clean = ref.trim().toLowerCase();
  if (!/^[0-9a-f]{16}$/.test(clean)) {
    return null;
  }

  try {
    const key = getKey();
    const iv = crypto.createHash("md5").update(key).digest();
    const decipher = crypto.createDecipheriv("aes-128-ctr", key, iv);
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(clean, "hex")),
      decipher.final(),
    ]);

    const pedidoId = decrypted.readUInt32BE(0);
    const expectedMac = crypto
      .createHmac("sha256", key)
      .update(decrypted.subarray(0, 4))
      .digest()
      .subarray(0, 4);

    if (!crypto.timingSafeEqual(decrypted.subarray(4, 8), expectedMac)) {
      return null;
    }

    return pedidoId > 0 ? pedidoId : null;
  } catch {
    return null;
  }
}
