export interface Lista {
  id: string;
  nombre: string;
  creada_por: string;
  created_at: string;
}

export interface Producto {
  id: string;
  lista_id: string;
  nombre: string;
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