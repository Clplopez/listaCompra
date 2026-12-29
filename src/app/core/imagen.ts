/**
 * Reduce una foto para usarla de fondo: como mucho "maximo" píxeles por el
 * lado largo y en JPEG. Una foto de 5 MB del móvil queda en unos 200-400 KB.
 */
export async function reducirImagen(archivo: File, maximo = 1920, calidad = 0.8): Promise<Blob> {
  // createImageBitmap ya gira la foto según cómo se hizo (vertical/horizontal)
  const imagen = await createImageBitmap(archivo);
  const escala = Math.min(1, maximo / Math.max(imagen.width, imagen.height));
  const ancho = Math.round(imagen.width * escala);
  const alto = Math.round(imagen.height * escala);

  // Dibujamos la imagen más pequeña en un canvas y lo exportamos a JPEG
  const canvas = document.createElement('canvas');
  canvas.width = ancho;
  canvas.height = alto;
  canvas.getContext('2d')!.drawImage(imagen, 0, 0, ancho, alto);
  imagen.close();

  return new Promise((resolver, rechazar) =>
    canvas.toBlob(
      (blob) => (blob ? resolver(blob) : rechazar(new Error('No se pudo convertir la imagen'))),
      'image/jpeg',
      calidad,
    ),
  );
}
