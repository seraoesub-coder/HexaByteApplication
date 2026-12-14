export interface Technicien {
  id: number;
  nom: string;
  prenom: string;
  telephone: string;
  niveauExperience: number; // 1 à 5
  actif: boolean;
}

export interface TechnicienCreateUpdate {
  nom: string;
  prenom: string;
  telephone: string;
  niveauExperience: number; // 1 à 5
  actif?: boolean | null;
}

// technicians.model.ts
export interface TechnicienRequest {
  nom: string;
  prenom: string;
  telephone: string;
  niveauExperience: number; // 1..5
  actif?: boolean;
}