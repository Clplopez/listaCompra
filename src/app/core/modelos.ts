export interface Lista {
  id: string;
  nombre: string;
  /** Color principal de la app para esta lista (#rrggbb). */
  color: string;
  /** Nombre que se le ha puesto a "Otros" (los productos sin categoría). */
  otros_nombre: string;
  /** Cuántas categorías hay por encima de "Otros" (0 = la primera). */
  otros_posicion: number;
  /** Ruta de la imagen de fondo en el bucket "fondos" (null = sin fondo). */
  fondo: string | null;
  creada_por: string;
  created_at: string;
}

export interface Producto {
  id: string;
  lista_id: string;
  nombre: string;
  /** Texto libre: "2", "500 g", "1 docena"... null si no se indica. */
  cantidad: string | null;
  comprado: boolean;
  comprado_en: string | null;
  categoria_id: string | null;
  orden: number;
  created_at: string;
  updated_at: string;
}

export interface Nota {
  id: string;
  producto_id: string;
  texto: string;
  created_at: string;
}

export interface Categoria {
  id: string;
  lista_id: string;
  nombre: string;
  orden: number;
  created_at: string;
}
