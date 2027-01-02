/** Lo que contesta el servidor. El contrato completo está en mobile-api/CONTRATO.md.
 *  Una prueba del servidor lee estos tipos y revisa que mande cada campo (los de un renglón no los mira). */
export type Permissions = { calls_audio: boolean; calls_notes: boolean; cvs_call: boolean; cvs_write: boolean; onboarding_manage: boolean };
export type Store = { key: string; name: string; address: string };
export type PushKind = 'applications' | 'interviews' | 'messages';
export type Me = {
  user: { email: string; role: 'admin' | 'interviewer' | 'viewer'; photo_url: string; all_brands: boolean };
  permissions: Permissions;
  brands: Store[];
  /** false: el servidor no tiene el teléfono configurado. */
  can_call: boolean;
  push: { registered: boolean; prefs: Record<PushKind, boolean> };
};

export type Stage = 'nuevo' | 'no_contesto' | 'entrevistado' | 'aprobado' | 'indeciso' | 'contratado' | 'descartado';
export type Filter = Stage | 'prueba' | 'todos';
export type Person = {
  id: string;
  ids: string[];
  name: string;
  phone: string;
  brand_key: string;
  brand_name: string;
  role: string;
  role_name: string;
  /** Los puestos que eligió, con nombres que no se repiten. El principal va primero. */
  positions: string[];
  photo_url: string;
  source_name: string;
  applied_at: string;
  times_applied: number;
  stage: Stage;
  decision: string;
  onboarding_id: string;
  scheduled_call_at: string;
  trial_at: string;
  trial_state: '' | 'agendada' | 'por_decidir' | 'en_espera' | 'cerrada';
  has_text: boolean;
  /** La postulación con la que HRBOT puede llamar; vacío si no hay ninguna. */
  call_id: string;
  calls: number;
  last_call_at: string;
  last_outcome: string;
  interview_id: string;
  interview_at: string;
  score: number | null;
  recommendation: string;
  in_call: string;
};
export type Interview = {
  id: string;
  at: string;
  score: number | null;
  recommendation: string;
  summary: string;
  warmth: number | null;
  fluency: number | null;
  english: string;
  english_detail: string;
  experience: string;
  area: string;
  availability: string;
  salary: string;
  stay_plan: string;
  stay_detail: string;
  mobility: string;
  outcome: string;
  duration_sec: number | null;
  has_audio: boolean;
  notes: string;
  alt_brand_key: string;
  alt_role_key: string;
};
export type FullPerson = Person & {
  cv_text: string;
  cv_url: string;
  custom_question: string;
  interviews: Interview[];
};
export type People = {
  counts: Record<Filter, number>;
  positions: { key: string; name: string; count: number }[];
  /** Cuántas personas hay en cada local, por su clave. */
  stores: Record<string, number>;
  total: number;
  next_offset: number | null;
  people: Person[];
};

export type Conversation = {
  phone: string;
  name: string;
  person_id: string;
  brand_key: string;
  brand_name: string;
  role_name: string;
  photo_url: string;
  preview: string;
  inbound: boolean;
  at: string;
  opted_out: boolean;
  waiting?: boolean;
};
export type Message = {
  id: string;
  created_at: string;
  direction: string;
  body: string;
  status: string;
};
export type Guard = { blocked_cooldown?: boolean; cooldown_remaining_ms?: number; blocked_pending?: boolean };
export type Thread = {
  phone: string;
  opted_out: boolean;
  contact: { cv_id: string; candidate_name: string; brand: string; brand_key: string; role: string };
  guard: Guard;
  messages: Message[];
};

export type Paper = { key: string; label: string; done: boolean };
export type Onboarding = {
  id: string;
  person_id: string;
  name: string;
  phone: string;
  brand_key: string;
  brand_name: string;
  role_name: string;
  photo_url: string;
  type: string;
  status: 'faltan' | 'completo' | 'contratado';
  required: number;
  done: number;
  papers: Paper[];
  start_date: string;
  link_sent_at: string;
  created_at: string;
};

type Section = { total: number; people: Person[] };
export type Today = {
  now: string;
  nuevos: Section;
  entrevistas: Section;
  pruebas_hoy: Section;
  pruebas_por_decidir: Section;
  llamadas: Section;
  mensajes: { total: number; items: Conversation[] };
  ingresos: { total: number; items: Onboarding[] } | null;
  stores: { brand_key: string; brand_name: string; nuevos: number; entrevistas: number; pruebas: number }[];
  week: { date: string; count: number }[];
};
