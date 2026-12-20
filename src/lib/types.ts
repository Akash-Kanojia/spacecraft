export type ServiceCategory =
  | "carpentry"
  | "cabinetry"
  | "flooring"
  | "painting"
  | "lighting";

export type ProjectStatus =
  | "draft"
  | "designing"
  | "previewed"
  | "briefed"
  | "matched"
  | "awaiting_carpenter"
  | "booked";

export type MatchMode = "quick" | "compare";

export interface DesignOption {
  id: string;
  title: string;
  summary: string;
  styleTag: string;
  suggestedMaterials: string[];
  estimatedBudgetRange: { min: number; max: number; currency: string };
  imagePrompt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  source?: "text" | "transcribe_live" | "voice_live";
  roomObservations?: string[];
  quickReplies?: string[];
  designOptions?: DesignOption[];
  readyToVisualize?: boolean;
}

export interface PreviewEntry {
  id: string;
  url: string;
  promptUsed: string;
  tweakLabel?: string;
  imageSize: "1K" | "2K";
  masked: boolean;
  interactionId?: string;
  createdAt: string;
  qc?: DecisionGateResult;
}

export interface DecisionAnswerSummary {
  type: "noul" | "choice" | "score";
  value: number | string;
  confidence: number;
  probabilities?: Record<string, number>;
}

export interface DecisionGateResult {
  gate: "upload_triage" | "preview_qc" | "brief_readiness";
  model: string;
  evaluatedAt: string;
  answers: Record<string, DecisionAnswerSummary>;
  fallbackUsed?: boolean;
}

export interface FairCostBreakdown {
  frontAreaSqFt: number;
  boardSqFt: number;
  carcassLabel: string;
  carcassRatePerSqFt: number;
  finishLabel: string;
  finishRatePerSqFt: number;
  hardwareAllowanceINR: number;
  consumablesAllowanceINR: number;
  estimatedLaborDays: number;
  dailyCrewRateINR: number;
  materialsMin: number;
  materialsMax: number;
  laborMin: number;
  laborMax: number;
  installMin: number;
  installMax: number;
  totalMin: number;
  totalMax: number;
  subtotalMin: number;
  subtotalMax: number;
  launchDiscountINR: number;
  launchDiscountLabel: string;
  platformFeeINR: number;
  showroomBenchmarkINR: number;
  estimatedSavingsINR: number;
  assumptions: string[];
}

export interface ProjectBrief {
  title: string;
  serviceCategory: ServiceCategory;
  roomType: string;
  dimensions: {
    widthCm: number;
    heightCm: number;
    depthCm: number;
    clearanceNotes: string;
  };
  materials: Array<{
    component: string;
    specification: string;
    finish: string;
  }>;
  features: string[];
  complexity: "simple" | "moderate" | "custom_complex";
  estimatedTimelineDays: { min: number; max: number };
  costEstimate: {
    currency: string;
    materialsMin: number;
    materialsMax: number;
    laborMin: number;
    laborMax: number;
    installMin: number;
    installMax: number;
    totalMin: number;
    totalMax: number;
    assumptions: string[];
  };
  fairRateCard?: FairCostBreakdown;
  buildNotesForPro: string[];
  openMeasurementsToVerify: string[];
}

export interface Professional {
  id: string;
  name: string;
  studioName: string;
  isIndependent?: boolean;
  source?: "registered" | "seeded";
  phoneHint?: string;
  dailyLaborRateINR?: number;
  serviceCategories: ServiceCategory[];
  specialties: string[];
  location: { area: string; city: string; lat: number; lng: number };
  rating: number;
  reviewCount: number;
  completedJobs: number;
  priceTier: "value" | "mid" | "premium";
  availabilityStatus: "available_now" | "next_week" | "waitlist";
  earliestStartDays: number;
  responseTimeHrs: number;
  avgRateMultiplier: number;
  portfolioSummary: string;
  yearsExperience: number;
  badge?: string;
  registeredAt?: string;
}

export interface MatchFactorBreakdown {
  specialty: number;
  proximity: number;
  rating: number;
  availability: number;
  budgetFit: number;
}

export interface QuoteProposal {
  id: string;
  projectId: string;
  professionalId: string;
  professionalSnapshot: Pick<
    Professional,
    | "name"
    | "studioName"
    | "isIndependent"
    | "source"
    | "dailyLaborRateINR"
    | "rating"
    | "reviewCount"
    | "location"
    | "earliestStartDays"
    | "availabilityStatus"
    | "responseTimeHrs"
    | "yearsExperience"
    | "badge"
  >;
  matchScore: number;
  distanceKm: number;
  factors: MatchFactorBreakdown;
  matchRationale: string;
  totalPrice: number;
  breakdown: { materials: number; labor: number; installation: number };
  timelineDays: number;
  warrantyMonths: number;
  materialNote: string;
  message: string;
  status:
    | "proposed"
    | "pending_acceptance"
    | "accepted_by_carpenter"
    | "countered"
    | "accepted"
    | "declined";
  carpenterResponseNote?: string;
  counterPrice?: number;
  pitchedAt?: string;
  respondedAt?: string;
}

export interface MapsWorkshopResult {
  name: string;
  area?: string;
  summary: string;
  uri?: string;
}

export interface ResearchReport {
  status: "in_progress" | "completed" | "failed";
  interactionId?: string;
  markdown?: string;
  error?: string;
  startedAt: string;
  completedAt?: string;
}

export interface UserLocation {
  area: string;
  city: string;
  lat: number;
  lng: number;
}

export interface Project {
  id: string;
  ownerUid: string;
  title: string;
  serviceCategory: ServiceCategory;
  status: ProjectStatus;
  roomPhotoUrl: string;
  roomPhotoMimeType: string;
  initialPrompt: string;
  location: UserLocation;
  lastInteractionId?: string;
  selectedOptionId?: string;
  selectedOption?: DesignOption;
  latestPreviewUrl?: string;
  previewHistory: PreviewEntry[];
  messages: ChatMessage[];
  decisions: Partial<Record<DecisionGateResult["gate"], DecisionGateResult>>;
  brief?: ProjectBrief;
  matchMode?: MatchMode;
  quotes: QuoteProposal[];
  pitchedQuoteIds?: string[];
  acceptedQuoteId?: string;
  bookingRef?: string;
  nearbyMatchStatus?: "found" | "no_local_carpenters";
  mapsDiscovery?: {
    summary: string;
    workshops: MapsWorkshopResult[];
    searchedAt: string;
  };
  researchReport?: ResearchReport;
  createdAt: string;
  updatedAt: string;
}
