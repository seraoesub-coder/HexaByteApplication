import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { API_URL } from '../core/config/api.config';
import { Page } from '../core/models/page.model';

/** Vue complète d'un technicien (correspond à TechnicienAdminResponse côté backend). */
export interface Technicien {
  id: number;
  nom: string;
  prenom: string;
  telephone: string;
  niveauExperience: number; // 1 à 5
  actif: boolean;
}

/** Corps de création (POST) et modification complète (PUT) d'un technicien. */
export interface TechnicienRequest {
  nom: string;
  prenom: string;
  telephone: string;
  niveauExperience: number; // 1 à 5
  actif?: boolean | null;
}

export interface PageResponse<T> {
  content: T[];
  totalElements?: number;
  totalPages?: number;
}

/** Gestion des techniciens. Correspond à TechnicienAdminController côté backend. */
@Injectable({ providedIn: 'root' })
export class TechniciensService {

  private readonly baseUrl = 'http://localhost:8080/api/admin/techniciens';

  constructor(private http: HttpClient) {}

 lister(q?: string, page = 0, size = 20, sort = 'nom,asc'): Observable<PageResponse<Technicien>> {
    let params = new HttpParams()
      .set('page', String(page))
      .set('size', String(size))
      .set('sort', sort);
    if (q?.trim()) {
      params = params.set('q', q.trim());
    }
    return this.http.get<PageResponse<Technicien>>(this.baseUrl, { params });
  }

  creer(payload: TechnicienRequest): Observable<Technicien> {
    return this.http.post<Technicien>(this.baseUrl, payload);
  }

  modifier(id: number, payload: TechnicienRequest): Observable<Technicien> {
    return this.http.put<Technicien>(`${this.baseUrl}/${id}`, payload);
  }

  changerStatut(id: number, actif: boolean): Observable<Technicien> {
    return this.http.patch<Technicien>(`${this.baseUrl}/${id}/statut`, { actif });
  }

  supprimer(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}