export interface Reference {
  id: string;
  type?: string;
  authors?: string[];
  year?: number | string;
  title: string;
  venue?: string;
  doi?: string;
  url?: string;
  topic?: string;
  tags?: string[];
  method?: string;
  data?: string;
  key_finding?: string;
  limitation?: string;
  relevance?: string;
  quotable?: string;
  screening?: "pending" | "included" | "excluded" | string;
  screening_reason?: string;
  verified?: boolean;
  pdf?: string;
  added?: string;
  relevance_stars?: number; // 내 연구 관련성·영향력 별점 1~5 (AI 평가)
  relevance_reason?: string;
}

export interface Concept {
  id: string;
  term: string;
  term_ko?: string;
  status?: "draft" | "defined" | "locked" | string;
  category?: string;
  related?: string[];
  updated?: string;
  body: string;
  file: string; // vault-relative path
}

export interface EvidenceRow {
  metric: string;
  baseline?: string;
  dfab?: string;
  improvement?: string;
  unit?: string;
  source_file?: string;
  calculation?: string;
  data_type?: "measured" | "estimate" | "pending" | string;
  confidence?: string;
  note?: string;
}

export interface EvidenceFile {
  package: string;
  label?: string;
  data_items?: string[];
  rows: EvidenceRow[];
}

export interface Chapter {
  id: string;
  number: number;
  title: string;
  status?: "outline" | "drafting" | "review" | "done" | string;
  updated?: string;
  file: string; // vault-relative path
  versionCount?: number;
}

