/**
 * Comprime e redimensiona uma imagem selecionada no navegador para WebP/JPEG leve
 * (~15–45 KB), permitindo salvar direto no banco PostgreSQL (Vercel/Neon) sem precisar
 * de storage externo pago.
 */
export async function comprimirImagemParaDataUrl(
  file: File,
  maxDimension = 520,
  quality = 0.8
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Selecione um arquivo de imagem válido (JPG, PNG ou WebP).");
  }

  if (file.size > 15 * 1024 * 1024) {
    throw new Error("A imagem original é muito grande (máximo 15 MB).");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(new Error("Não foi possível carregar a imagem selecionada."));
      image.src = objectUrl;
    });

    const ratio = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * ratio));
    const height = Math.max(1, Math.round(img.height * ratio));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Não foi possível processar a imagem neste navegador.");
    }

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    // Tenta WebP primeiro (mais leve); fallback para JPEG
    let dataUrl = canvas.toDataURL("image/webp", quality);
    if (!dataUrl.startsWith("data:image/webp")) {
      dataUrl = canvas.toDataURL("image/jpeg", quality);
    }

    // Se ainda ficar acima de ~350 KB, reduz um pouco mais a qualidade
    if (dataUrl.length > 350000) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.65);
    }

    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
