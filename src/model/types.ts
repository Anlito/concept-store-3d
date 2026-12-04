/* Modèle de données unique du projet. Toutes les longueurs sont en mètres, les angles en degrés.
   Repère du plan : x vers la droite, y vers le bas (vue de dessus). En 3D : (x, y) du plan → (x, 0, y). */

export interface Vec2 { x: number; y: number }

export type FloorMaterial = 'parquet' | 'beton' | 'carrelage' | 'terrazzo' | 'peinture';
export type WallMaterial = 'peinture' | 'beton' | 'carrelage' | 'brique' | 'bois' | 'bardage' | 'pierre';
export type OpeningType = 'porte' | 'fenetre' | 'vitrine';

/** Revêtement d'un mur : face intérieure (material, color) et face extérieure, la façade (outMaterial, outColor). */
export interface WallStyle { material: WallMaterial; color: string; outMaterial?: WallMaterial; outColor?: string }

/** Ouverture posée sur le mur n° `wall` (le mur i va du sommet i au sommet i+1 du sol ; au-delà, les cloisons). */
export interface Opening {
  id: string;
  wall: number;
  type: OpeningType;
  /** Position du milieu de l'ouverture, mesurée depuis le début du mur, côté intérieur (m). */
  t: number;
  width: number;
  height: number;
  /** Hauteur du bas de l'ouverture (allège), 0 pour une porte (m). */
  sill: number;
  /** Style de menuiserie (voir OPENING_STYLES) ; absent = style par défaut du type. */
  style?: string;
  /** Couleur de la menuiserie (cadre, ou vantail d'une porte pleine) ; absente = couleur du style. */
  color?: string;
  /** Porte : s'ouvre vers la rue (ou le côté 2 d'une cloison) au lieu de l'intérieur (côté 1). */
  openOut?: boolean;
  /** Porte : charnière à droite (vue depuis l'intérieur ou le côté 1) au lieu de la gauche. */
  flipHinge?: boolean;
}

export interface Floor {
  /** Polygone fermé, sommets dans le sens horaire (aire signée positive, y vers le bas). */
  points: Vec2[];
  material: FloorMaterial;
  color: string;
}

export interface Walls {
  height: number;
  thickness: number;
  /** Un style par mur, dans l'ordre des côtés du sol. */
  styles: WallStyle[];
}

/** Cloison intérieure (séparer des espaces : réserve, cabines, caisse…). Axe de a à b, épaisseur des murs.
    Côté 1 : material et color ; côté 2 : outMaterial et outColor (le côté 1 par défaut).
    Pour les ouvertures et les images, la cloison j est le mur n° (nombre de côtés du sol + j). */
export interface Partition {
  id: string;
  a: Vec2;
  b: Vec2;
  /** Hauteur propre (cloison basse) ; absente = hauteur des murs. */
  height?: number;
  style: WallStyle;
}

/** Revêtements propres à une pièce (zone fermée par le contour et les cloisons), accrochés à un point intérieur. */
export interface RoomStyle {
  at: Vec2;
  floor?: { material: FloorMaterial; color: string };
  /** Murs de la pièce (faces intérieures et côtés des cloisons qui la bordent). */
  wall?: { material: WallMaterial; color: string };
}

/** Revêtement d'un seul pan de mur, accroché à un point juste devant lui (quelques cm dans la pièce). */
export interface PanStyle { at: Vec2; material: WallMaterial; color: string }

export interface Team { name: string; members: string; klass: string }

export interface Project {
  format: 'concept-store-3d';
  version: 1;
  id: string;
  name: string;
  team: Team;
  floor: Floor | null;
  walls: Walls;
  /** Cloisons intérieures. */
  partitions: Partition[];
  /** Revêtements par pièce (sinon : celui du sol et celui de chaque mur). */
  rooms?: RoomStyle[];
  /** Pans de mur décorés à part (priorité sur les murs de la pièce). */
  pans?: PanStyle[];
  openings: Opening[];
  objects: PlacedObject[];
  /** Meubles créés par l'équipe (atelier), enregistrés avec le projet. */
  creations: Creation[];
  /** Images importées et images posées. */
  assets: ImageAsset[];
  images: PlacedImage[];
  /** L'autre niveau (étage ou rez-de-chaussée), quand la boutique a un étage (voir model/levels.ts). */
  autreNiveau?: LevelData;
  /** Niveau au premier plan : 0 = rez-de-chaussée (toujours dans les fichiers enregistrés), 1 = étage. */
  niveau?: 0 | 1;
  /** Étapes du projet cochées par l'équipe (identifiants, voir app/guide/steps.ts). */
  steps?: string[];
  /** Projet modèle fourni par l'enseignant : ne jamais l'écraser. */
  isTemplate?: boolean;
}

/** Ce qui appartient à un niveau (le reste du projet est commun aux deux niveaux). */
export type LevelData = Pick<Project, 'floor' | 'walls' | 'partitions' | 'openings' | 'objects' | 'images' | 'rooms' | 'pans'>;

/** Objet posé dans la boutique (meuble, plante, décor…). */
export interface PlacedObject {
  id: string;
  /** Identifiant du modèle dans la bibliothèque (base, créations de l'équipe ou ajouts du professeur). */
  model: string;
  /** Centre de l'emprise au sol, dans le plan (m). */
  x: number;
  y: number;
  /** Hauteur du bas de l'objet au-dessus du sol (m). */
  z: number;
  /** Rotation dans le sens horaire vu de dessus (degrés). */
  rot: number;
  /** Dimensions réelles : largeur, profondeur, hauteur (m). */
  size: { w: number; d: number; h: number };
  /** Couleur choisie, ou null pour les couleurs d'origine. */
  color: string | null;
  locked: boolean;
}

/* ---------- Atelier de création (niveau B) ---------- */
export type VolumeType = 'boite' | 'arrondie' | 'cylindre' | 'plan' | 'arche' | 'boule' | 'demiboule' | 'cone' | 'pyramide' | 'tube' | 'demirond' | 'prisme' | 'modele'
  // Éléments de meuble tout faits
  | 'porte' | 'tiroirs' | 'caisson' | 'pieds' | 'poignee' | 'rideau' | 'claustra' | 'portant' | 'coussin';
export type Poignee = 'aucune' | 'bouton' | 'barre' | 'longue' | 'coquille';
/** Matière d'un volume (absente = peinture mate). Verre et plexiglas sont transparents ; le cannage est ajouré. */
export type Matiere = 'laque' | 'bois' | 'metal' | 'miroir' | 'marbre' | 'terrazzo' | 'beton' | 'tissu' | 'velours' | 'cuir' | 'cannage' | 'verre' | 'plexi';

/** Volume simple d'une création. Longueurs en mètres, repère du meuble : x et y au sol, z vers le haut. */
export interface Volume {
  id: string;
  type: VolumeType;
  name: string;
  /** Coin du volume (avant rotation), depuis le coin du meuble. */
  x: number; y: number; z: number;
  /** Boîte, arche, prisme : longueur, profondeur, hauteur. Cylindre, tube, demi-rond : w = diamètre, h = hauteur.
      Boule, demi-boule : w = diamètre. Boîte arrondie : comme la boîte, t = rayon de l'arrondi. Pyramide : base w × d, hauteur h. Cône : w = diamètre du bas, d = diamètre du haut (0 = pointe), h = hauteur.
      Plan : w = longueur, d = largeur (h inutilisé). */
  w: number; d: number; h: number;
  /** Épaisseur du plan, de l'arche ou du tube. */
  t: number;
  /** Cylindre, tube ou demi-rond couché ; plan debout ; prisme en coin (triangle rectangle) ; demi-boule à l'envers (côté plat en haut). */
  turned: boolean;
  /** Rotation autour de la verticale, vue de dessus (degrés, sens horaire). */
  rot: number;
  /** Inclinaison vers l'avant (degrés ; négatif = vers l'arrière). */
  tiltX?: number;
  /** Inclinaison vers la droite (degrés ; négatif = vers la gauche). */
  tiltY?: number;
  color: string;
  /** Matière : peinture mate (absente), bois, métal, marbre, tissu…, verre (presque transparent) ou plexiglas (transparent teinté). */
  matiere?: Matiere;
  /* ---------- Éléments de meuble ----------
     Porte : w × h, t = épaisseur. Tiroirs : caisson w × d × h, n façades. Caisson (étagère) : w × d × h, t = planches,
     n tablettes, n2 séparations. Pieds : quatre pieds dans w × d, hauteur h, t = section. Poignée : w = longueur, t = section.
     Rideau : w × h, t = profondeur des plis. Claustra : w × h, d = profondeur des lattes, t = largeur, n lattes.
     Portant : w × d × h, t = diamètre du tube. Coussin : w × d × h. */
  /** Variante de l'élément (porte vitrée, pieds compas, rideau ouvert…). */
  style?: string;
  /** Nombre de tiroirs, de tablettes ou de lattes. */
  n?: number;
  /** Nombre de séparations verticales (caisson). */
  n2?: number;
  /** Poignée d'une porte ou des tiroirs. */
  poignee?: Poignee;
  /** Couleur et matière des accessoires (poignées, tringle). */
  color2?: string;
  matiere2?: Matiere;
  /** Caisson avec un fond ; rideau avec sa tringle. */
  fond?: boolean;
  /** Masqué dans l'atelier seulement (pour travailler sur les volumes cachés). */
  hidden?: boolean;
  /** Modèle importé (Tinkercad) : w, d, h = taille voulue ; color vide = couleurs d'origine. */
  mesh?: ImportedMesh;
  /** Dessins, textes et images de l'élève, face par face (volumes à faces planes, cylindre et tube). */
  dessins?: Partial<Record<Face, Dessin[]>>;
}

/** Face d'un volume, vue de l'extérieur (le devant regarde l'avant du meuble). « Tour » : le côté arrondi
    d'un cylindre ou d'un tube, déroulé comme une étiquette (son milieu est devant). */
export type Face = 'devant' | 'derriere' | 'gauche' | 'droite' | 'dessus' | 'dessous' | 'tour';
/** Style de crayon ; la gomme efface les traits déjà faits sur la face. */
export type Crayon = 'crayon' | 'feutre' | 'marqueur' | 'craie' | 'pinceau' | 'gomme';
export type Police = 'arrondie' | 'classique' | 'manuscrite' | 'affiche' | 'machine';
/** Trait ou texte posé sur une face. Coordonnées en mètres depuis le centre de la face,
    x vers la droite et y vers le haut quand on la regarde de face. */
export type Dessin =
  | { k: 'trait'; outil: Crayon; c: string; /** épaisseur (m) */ e: number; /** points x0, y0, x1, y1… */ p: number[] }
  | { k: 'texte'; t: string; c: string; police: Police; /** hauteur des lettres (m) */ e: number; x: number; y: number; gras?: boolean }
  /** Image collée (PNG ou JPG réduit à 1024 px, gardé dans la création) : centre x, y, largeur w, hauteur h (m), rotation (degrés, sens horaire). */
  | { k: 'image'; id: string; name: string; data: string; x: number; y: number; w: number; h: number; rot?: number };

/** Maillage importé d'un fichier OBJ, en mètres, dans les axes 3D (x largeur, y hauteur, z profondeur).
    Les positions sont quantifiées sur 16 bits et encodées en base64 pour garder le fichier projet léger. */
export interface ImportedMesh {
  id: string;
  /** Nom du fichier d'origine. */
  source: string;
  /** Taille d'origine (m) après conversion des millimètres : [largeur, hauteur, profondeur]. */
  size: [number, number, number];
  triangles: number;
  parts: { color: string; pos: string }[];
}

/** Meuble créé par l'équipe dans l'atelier (« Mes créations »). */
export interface Creation {
  id: string;
  name: string;
  cat: string;
  team: string;
  volumes: Volume[];
  updated: number;
}

/* ---------- Images importées (PNG / JPG) ---------- */
export type ImageTarget = 'cadre' | 'tapisserie' | 'tapis' | 'vitrine';

/** Image importée par l'élève, réduite à 2048 px au plus, gardée dans le projet. */
export interface ImageAsset {
  id: string;
  name: string;
  /** data URL (PNG si l'image a de la transparence, JPEG sinon). */
  data: string;
  w: number;
  h: number;
}

/** Image posée dans la boutique (visible en 3D seulement, jamais sur le plan A3). */
export interface PlacedImage {
  id: string;
  asset: string;
  target: ImageTarget;
  /** Mur porteur (cadre, tapisserie, vitrine), ou cloison (voir Partition). */
  wall: number;
  /** Position du centre : 0 à 1 le long du mur (ou du sol en largeur), 0 à 1 en hauteur (ou en profondeur). */
  x: number;
  y: number;
  /** Largeur de l'image, ou d'un motif quand elle est répétée (m). */
  size: number;
  /** Rotation dans son plan (degrés). */
  rot: number;
  /** Répéter le motif sur tout le mur ou tout le sol. */
  repeat: boolean;
  /** Face du mur : intérieur (par défaut) ou façade, côté rue (enseigne, vitrophanie vue de dehors…).
      Sur une cloison : côté 1 (int) ou côté 2 (ext). */
  side?: 'int' | 'ext';
}
