/** Boat catalogue types. The catalogue itself (canoes.ts) is generated from manufacturers' published specs. */
export type BoatKind = 'Tandem canoe' | 'Solo canoe' | 'Kayak';
export type CatalogMaterial = { name: string; weightKg?: number; weight?: string };
export type CatalogBoat = {
  id: string;
  maker: string;
  model: string;
  /** Which "Add a boat" kinds list this model. A tandem that can be paddled solo shows under both. */
  kinds: BoatKind[];
  line?: string;
  lengthCm?: number;
  widthCm?: number;
  gunwaleCm?: number;
  depthCm?: number;
  bowDepthCm?: number;
  rocker?: string;
  capacity?: string;
  materials: CatalogMaterial[];
  use?: string;
  /** What the maker builds it for. Missing means not clear yet (the owner says which). Whitewater boats can also go on flat water trips. */
  paddling?: 'whitewater' | 'flatwater';
  url?: string;
  /** Raw spec text as published, for display. */
  spec?: { length?: string; width?: string; depth?: string; bowDepth?: string };
  note?: string;
};
