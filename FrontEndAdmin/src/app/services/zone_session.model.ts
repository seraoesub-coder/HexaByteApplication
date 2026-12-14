export type ZoneStatus = 'available' | 'occupied' | 'in_maintenance' | 'closed';
export type SessionStatus = 'active' | 'closed';
export type UiZoneStatus = 'available' | 'occupied' | 'maintenance' | 'closed';

export interface Zone {
  id: number;
  code: string;
  name: string;
  status: UiZoneStatus;
  statusLabel: string;
  pseudo?: string;
  avatarUrl?: string;
}

export interface CreateZoneRequest {
  code: string;
  name?: string;
  serialChar?: string;
}

export interface OpenSessionRequest {
  agentPseudo?: string;
  token?: string;
}

export interface CloseSessionRequest {
  reason?: string;
  nextZoneStatus?: ZoneStatus;
}

export interface ZoneStatusRequest {
  status: ZoneStatus;
  agentPseudo?: string;
  token?: string;
  reason?: string;
}

export interface ZoneSessionResponse {
  id: number;
  zoneId: number;
  zoneCode: string;
  agentPseudo: string;
  sessionToken: string | null;
  status: SessionStatus;
  closeReason: string | null;
  openedAt: string;
  closedAt: string | null;
}

export interface ZoneStateResponse {
  id: number;
  code: string;
  name: string;
  status: ZoneStatus;
  agentPseudo: string | null;
  serialChar: string;
  updatedAt: string;
}