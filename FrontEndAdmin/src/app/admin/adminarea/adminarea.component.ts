import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Technicien } from '../../services/technicians.model';
import { TechniciensService ,  TechnicienRequest} from '../../services/technicians.service';
import { ZoneSessionService } from '../../services/zone_session.service';
import {
  CreateZoneRequest,
  ZoneStateResponse,
  ZoneStatus,
  ZoneStatusRequest,
} from '../../services/zone_session.model';

export type ZoneStatut = 'available' | 'occupied' | 'in_maintenance' | 'closed';

export interface SupervisorReport {
  id: number;
  zone: string;
  author: string;
  category: 'RESEAU' | 'SUPPORT_CLIENT';
  summary: string;
  createdAt: string;
}

export interface ZoneItem {
  id: number;
  code: string;
  nom?: string;
  operateur: string;
  statut: ZoneStatut;
  motif?: string;
}

export interface CandidateTechnicien {
  id: number;
  nom: string;
  prenom: string;
  telephone: string;
  niveauExperience: number;
  previousCompany: string;
  cvSummary: string;
  decision: 'EN_ATTENTE' | 'ACCEPTE' | 'REFUSE';
}

export interface MailEntry {
  id: number;
  email: string;
  body: string;
  date: string;
}

@Component({
  selector: 'app-adminarea',
  templateUrl: './adminarea.component.html',
  standalone: true,
  imports: [FormsModule, CommonModule],
  styleUrls: ['./adminarea.component.css'],
})
export class AdminareaComponent implements OnInit, OnDestroy {
  constructor(
    private techniciensService: TechniciensService,
    private zoneSessionService: ZoneSessionService
  ) {}

  // Ligne 1 : Bienvenue Admin + Horloge
  welcomeMessage = 'Bienvenue dans votre espace d’administration Hexabyte';
  externalProjectUrl = 'https://github.com/elyesmehri';
  currentClock = new Date();

  // Ligne 2 : Note personnelle (file.txt)
  personalFileName = 'file.txt';
  personalNoteText = '';
  noteStatusMessage = '';

  // Ligne 3 : Espace Superviseur + Choix accès + Modale rapports
  supervisorChoice: 'ACCES_GARANTI' | 'REMISE_DES_CLES' = 'REMISE_DES_CLES';
  durationMinutes = 5;
  remainingSeconds = 0;
  reportsModalOpen = false;

  supervisorReports: SupervisorReport[] = [
    {
      id: 1,
      zone: 'Zone 3',
      author: 'Superviseur Terrain',
      category: 'RESEAU',
      summary: 'Zone 3 présente un mauvais réseau : coupures fréquentes et débit faible.',
      createdAt: '03:10',
    },
    {
      id: 2,
      zone: 'Zone 1',
      author: 'Superviseur Terrain',
      category: 'SUPPORT_CLIENT',
      summary: 'Signalement : un agent_support n’a pas été aimable avec un client.',
      createdAt: '03:24',
    },
  ];

  // Ligne 4 : Zones
  showAllZones = false;
  zones: ZoneItem[] = [];

  newZoneCode = '';
  newZoneNom = '';
  newZoneOperateur = '';
  newZoneStatut: ZoneStatut = 'available';
  newZoneMotif = '';

  zoneModalOpen = false;
  editingZone: ZoneItem | null = null;
  modalZoneStatut: ZoneStatut = 'available';
  modalZoneOperateur = '';
  modalZoneMotif = '';

  // Ligne 5 : Entretien Techniciens & Table CRUD
  candidates: CandidateTechnicien[] = [
    {
      id: 201,
      nom: 'Trabelsi',
      prenom: 'Karim',
      telephone: '52111222',
      niveauExperience: 3,
      previousCompany: 'Tunisie Telecom',
      cvSummary: '4 ans en diagnostic FTTH, maintenance routeurs pro et support escalade terrain.',
      decision: 'EN_ATTENTE',
    },
    {
      id: 202,
      nom: 'Gharbi',
      prenom: 'Nadia',
      telephone: '24333444',
      niveauExperience: 4,
      previousCompany: 'Ooredoo Tunisie',
      cvSummary: '5 ans en supervision réseau régional, résolution pannes critiques et gestion incidents.',
      decision: 'EN_ATTENTE',
    },
    {
      id: 203,
      nom: 'Khelifi',
      prenom: 'Yassine',
      telephone: '98444555',
      niveauExperience: 2,
      previousCompany: 'Orange Tunisie',
      cvSummary: '2 ans en installation client, tests signal optique et relation client terrain.',
      decision: 'EN_ATTENTE',
    },
    {
      id: 204,
      nom: 'Bouazizi',
      prenom: 'Sarra',
      telephone: '55666777',
      niveauExperience: 5,
      previousCompany: 'Sagemcom',
      cvSummary: '6 ans en équipements télécom, audit qualité réseau et encadrement techniciens.',
      decision: 'EN_ATTENTE',
    },
  ];

  techForm: Partial<TechnicienRequest> & { id?: number } = {
    nom: '',
    prenom: '',
    telephone: '',
    niveauExperience: 2,
    actif: true,
  };
  editingTechId: number | null = null;

  // Ligne 6 : Data Analytics (.pbix path)
  pbixFilePath = 'C:\\Users\\Admin\\Desktop\\HexaByteApplication_DashBoard.pbix';
  analyticsActionStatus = '';

  // Ligne 7 : Prometheus & Grafana
  prometheusUrl = 'http://localhost:9090';
  grafanaUrl = 'http://localhost:3000';

  // Ligne 8 : Email section
  mailInputEmail = '';
  mailInputBody = '';
  mailEntries: MailEntry[] = [
    {
      id: 1,
      email: 'hexabyte@gmail.com',
      body: 'Rapport Zone 3 : mauvais réseau constaté. Vérification liaison demandée.',
      date: '03:15',
    },
    {
      id: 2,
      email: 'support-audit@hexabyte.tn',
      body: 'Retour client : un agent_support n’a pas été aimable avec un client.',
      date: '03:28',
    },
  ];

  private clockInterval: ReturnType<typeof setInterval> | null = null;
  private countdownInterval: ReturnType<typeof setInterval> | null = null;

  techniciens: Technicien[] = [];
  isLoading = false;
  errorMessage = '';
  txtContent = '';
  savedTxtContent = '';

  private readonly GATE_STORAGE_KEY = 'hexa_admin_gate_session';

 
  ngOnInit(): void {
    this.clockInterval = setInterval(() => {
      this.currentClock = new Date();
    }, 1000);

    this.chargerTechniciens();
    this.chargerZones();

    this.savedTxtContent = localStorage.getItem('illusion_notes_txt') ?? '';
    this.txtContent = this.savedTxtContent;

  }

  

    // --- Techniciens over HTTP ---
    chargerTechniciens(): void {
      this.isLoading = true;
      this.errorMessage = '';

      this.techniciensService.lister(undefined, 0, 20, 'nom,asc').subscribe({
        next: (page) => {
          this.techniciens = page.content ?? [];
          this.isLoading = false;
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Erreur lors du chargement des techniciens.';
          this.isLoading = false;
        },
      });
    }

  openExternalProject(): void {
    window.open(this.externalProjectUrl, '_blank', 'noopener,noreferrer');
  }

  // --- Ligne 2 : Lecture / Écriture file.txt ---
  openTxtFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.personalFileName = file.name;
    const reader = new FileReader();
    reader.onload = () => {
      this.personalNoteText = String(reader.result ?? '');
      this.noteStatusMessage = `Fichier "${this.personalFileName}" lu en mémoire.`;
    };
    reader.readAsText(file);
  }

  readTxtFile(): void {
    this.noteStatusMessage = this.personalNoteText
      ? `Lecture de ${this.personalFileName} (${this.personalNoteText.length} caractères).`
      : `${this.personalFileName} est vide ou non chargé.`;
  }

  writeTxtFile(): void {
    const blob = new Blob([this.personalNoteText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = this.personalFileName;
    a.click();
    URL.revokeObjectURL(url);
    this.noteStatusMessage = `Écriture / export généré pour ${this.personalFileName}.`;
  }

  // --- Ligne 3 : Superviseur ---
  setAccesGaranti(): void {
    const mins = Math.max(1, Number(this.durationMinutes) || 1);
    this.remainingSeconds = mins * 60;
    this.supervisorChoice = 'ACCES_GARANTI';

    if (this.countdownInterval) {
      clearInterval(this.countdownInterval);
    }

    this.countdownInterval = setInterval(() => {
      if (this.remainingSeconds > 1) {
        this.remainingSeconds -= 1;
      } else {
        this.setRemiseDesCles();
      }
    }, 1000);
  }

  setRemiseDesCles(): void {
    if (this.countdownInterval) {
      clearInterval(this.countdownInterval);
      this.countdownInterval = null;
    }
    this.remainingSeconds = 0;
    this.supervisorChoice = 'REMISE_DES_CLES';
  }

  addSampleReport(): void {
    const samples: Array<{ zone: string; category: 'RESEAU' | 'SUPPORT_CLIENT'; summary: string }> = [
      {
        zone: 'Zone 3',
        category: 'RESEAU',
        summary: 'Zone 3 a un mauvais réseau : signal dégradé et déconnexions fréquentes.',
      },
      {
        zone: 'Zone 2',
        category: 'SUPPORT_CLIENT',
        summary: 'Rapport : un agent_support n’a pas été aimable avec un client.',
      },
    ];
    const next = samples[this.supervisorReports.length % samples.length];
    this.supervisorReports.unshift({
      id: Date.now(),
      zone: next.zone,
      author: 'Superviseur Terrain',
      category: next.category,
      summary: next.summary,
      createdAt: this.currentClock.toTimeString().slice(0, 5),
    });
  }

  get formattedSupervisorTimer(): string {
    const m = Math.floor(this.remainingSeconds / 60);
    const s = this.remainingSeconds % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // --- Ligne 4 : Zones over HTTP (ZoneSessionService) ---
  get visibleZones(): ZoneItem[] {
    return this.showAllZones ? this.zones : this.zones.slice(0, 2);
  }

  private mapStateToZoneItem(z: ZoneStateResponse): ZoneItem {
    return {
      id: z.id,
      code: z.code,
      nom: z.name,
      operateur: z.agentPseudo ?? 'Disponible',
      statut: z.status,
      motif: z.serialChar ? `Char: ${z.serialChar}` : '',
    };
  }

  chargerZones(): void {
    this.errorMessage = '';
    this.zoneSessionService.listZones().subscribe({
      next: (list) => {
        this.zones = (list ?? []).map((z) => this.mapStateToZoneItem(z));
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Erreur lors du chargement des zones.';
      },
    });
  }

  addZone(): void {
    if (!this.newZoneCode.trim()) return;
    this.errorMessage = '';

    const payload: CreateZoneRequest = {
      code: this.newZoneCode.trim().toUpperCase(),
      name: this.newZoneNom.trim() || undefined,
      serialChar: this.newZoneMotif.trim() || undefined,
    };

    const customOperator = this.newZoneOperateur.trim();
    const customReason = this.newZoneMotif.trim();

    this.zoneSessionService.createZone(payload).subscribe({
      next: (created) => {
        const mapped = this.mapStateToZoneItem(created);
        if (customOperator) {
          mapped.operateur = customOperator;
        }
        if (customReason) {
          mapped.motif = customReason;
        }
        this.zones = [...this.zones, mapped];
        this.newZoneCode = '';
        this.newZoneNom = '';
        this.newZoneOperateur = '';
        this.newZoneStatut = 'available';
        this.newZoneMotif = '';
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Erreur lors de la création de la zone.';
      },
    });
  }

  openZonePatchModal(zone: ZoneItem): void {
    this.editingZone = zone;
    this.modalZoneStatut = zone.statut;
    this.modalZoneOperateur = zone.operateur;
    this.modalZoneMotif = zone.motif ?? '';
    this.zoneModalOpen = true;
  }

  confirmZonePatch(): void {
    if (!this.editingZone) return;
    this.errorMessage = '';

    const target = this.editingZone;
    const payload: ZoneStatusRequest = {
      status: this.modalZoneStatut as ZoneStatus,
      agentPseudo: this.modalZoneOperateur.trim() || undefined,
      reason: this.modalZoneMotif.trim() || undefined,
    };

    this.zoneSessionService.updateZoneStatus(target.code, payload).subscribe({
      next: (updated) => {
        const mapped = this.mapStateToZoneItem(updated);
        mapped.operateur = this.modalZoneOperateur.trim() || mapped.operateur;
        mapped.motif = this.modalZoneMotif.trim() || mapped.motif;
        this.zones = this.zones.map((z) =>
          z.id === target.id || z.code === target.code ? mapped : z
        );
        this.closeZoneModal();
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Erreur lors de la mise à jour de la zone.';
      },
    });
  }

  closeZoneModal(): void {
    this.zoneModalOpen = false;
    this.editingZone = null;
    this.modalZoneMotif = '';
  }

// --- Ligne 5 : Entretien & Table Techniciens over HTTP ---
  decideCandidate(c: CandidateTechnicien, decision: 'ACCEPTE' | 'REFUSE'): void {
    c.decision = decision;
    if (decision === 'ACCEPTE') {
      const payload: TechnicienRequest = {
        nom: c.nom.trim(),
        prenom: c.prenom.trim(),
        telephone: c.telephone.trim().replace(/\s+/g, ''),
        niveauExperience: c.niveauExperience,
        actif: true,
      };
      this.techniciensService.creer(payload).subscribe({
        next: (created) => {
          this.techniciens = [...this.techniciens, created];
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Erreur lors de l’ajout du technicien.';
        },
      });
    }
  }

  private buildTechnicienRequest(includeActif: boolean): TechnicienRequest | null {
    const nom = (this.techForm.nom ?? '').trim();
    const prenom = (this.techForm.prenom ?? '').trim();
    const telephone = (this.techForm.telephone ?? '').trim().replace(/\s+/g, '');
    const rawExp = Number(this.techForm.niveauExperience);
    const niveauExperience = Math.min(5, Math.max(1, Number.isFinite(rawExp) ? Math.round(rawExp) : 1));

    if (!nom || !prenom || !/^(\+216)?[0-9]{8}$/.test(telephone)) {
      this.errorMessage = 'Vérifiez nom, prénom et téléphone (8 chiffres, avec ou sans +216).';
      return null;
    }

    const req: TechnicienRequest = {
      nom,
      prenom,
      telephone,
      niveauExperience,
    };

    if (includeActif) {
      req.actif = Boolean(this.techForm.actif ?? true);
    }

    return req;
  }

  saveTechnicien(): void {
    this.errorMessage = '';

    if (this.editingTechId !== null) {
      const payload = this.buildTechnicienRequest(false);
      if (!payload) return;

      const id = this.editingTechId;
      this.techniciensService.modifier(id, payload).subscribe({
        next: (saved) => {
          this.techniciens = this.techniciens.map((t) =>
            t.id === id ? (saved ?? { ...t, ...payload, id }) : t
          );
          this.cancelEditTechnicien();
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Erreur lors de la modification du technicien.';
        },
      });
    } else {
      const payload = this.buildTechnicienRequest(true);
      if (!payload) return;

      this.techniciensService.creer(payload).subscribe({
        next: (created) => {
          this.techniciens = [...this.techniciens, created];
          this.techForm = { nom: '', prenom: '', telephone: '', niveauExperience: 2, actif: true };
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Erreur lors de la création du technicien.';
        },
      });
    }
  }

  startEditTechnicien(tech: Technicien): void {
    this.editingTechId = tech.id;
    this.techForm = { ...tech };
  }

  cancelEditTechnicien(): void {
    this.editingTechId = null;
    this.techForm = { nom: '', prenom: '', telephone: '', niveauExperience: 2, actif: true };
  }

  patchTechnicienStatut(tech: Technicien): void {
    this.errorMessage = '';
    const nextActif = !tech.actif;

    this.techniciensService.changerStatut(tech.id, nextActif).subscribe({
      next: (updated) => {
        tech.actif = updated?.actif ?? nextActif;
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Erreur lors du changement de statut.';
      },
    });
  }

  deleteTechnicien(id: number): void {
    this.errorMessage = '';

    this.techniciensService.supprimer(id).subscribe({
      next: () => {
        this.techniciens = this.techniciens.filter((t) => t.id !== id);
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Erreur lors de la suppression du technicien.';
      },
    });
  }

  // --- Ligne 6 : Exécution / ouverture fichier PBIX ---
  executePbixFile(): void {
    this.analyticsActionStatus = `Demande d'exécution locale pour : ${this.pbixFilePath} (nécessite un endpoint backend/service local côté Windows pour lancer Power BI Desktop directement depuis le navigateur).`;
  }

  // --- Ligne 8 : Email section ---
  addMailEntry(): void {
    if (!this.mailInputEmail.trim() || !this.mailInputBody.trim()) return;
    this.mailEntries.unshift({
      id: Date.now(),
      email: this.mailInputEmail.trim(),
      body: this.mailInputBody.trim(),
      date: this.currentClock.toTimeString().slice(0, 5),
    });
    this.mailInputEmail = '';
    this.mailInputBody = '';
  }

  saveTxtIllusion(): void {
    this.savedTxtContent = this.txtContent;
    localStorage.setItem('illusion_notes_txt', this.savedTxtContent);
  }

  ngOnDestroy(): void {
    if (this.clockInterval) clearInterval(this.clockInterval);
    if (this.countdownInterval) clearInterval(this.countdownInterval);
  }
}