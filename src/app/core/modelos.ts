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
  cantidad: number;
  comprado: boolean;
  comprado_en: string | null;
  created_at: string;
  updated_at: string;
}

export interface Nota {
  id: string;
  producto_id: string;
  texto: string;
  created_at: string;
}