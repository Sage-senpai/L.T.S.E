-- LTSE initial schema — scoped to the Phase 0 (hackathon MVP) tables.
-- Full model is in the blueprint §9; tables not needed until Phase 1+ are omitted for now
-- (pools, data_sources, risk_events, wallet_scans, agent_reports, outcome_records).

create table if not exists tokens (
  chain text not null default 'solana',
  mint_address text not null,
  name text,
  symbol text,
  decimals int,
  token_program text,
  first_seen_at timestamptz not null default now(),
  lifecycle_status text not null default 'active',
  primary key (chain, mint_address)
);

create table if not exists token_classes (
  chain text not null default 'solana',
  mint_address text not null,
  class text not null check (class in ('assessable', 'established', 'possible_spam', 'unknown')),
  rule_id text,
  class_version text not null default 'v1',
  classified_at timestamptz not null default now(),
  primary key (chain, mint_address),
  foreign key (chain, mint_address) references tokens (chain, mint_address)
);

create table if not exists metric_snapshots (
  id bigint generated always as identity primary key,
  chain text not null default 'solana',
  mint_address text not null,
  observed_at timestamptz not null,
  collected_at timestamptz not null default now(),
  price_usd numeric,
  liquidity_usd numeric,
  volume_24h_usd numeric,
  is_honeypot boolean,
  mint_authority_enabled boolean,
  freeze_authority_enabled boolean,
  source text not null,
  quality_status text not null default 'provider_reported'
    check (quality_status in ('verified', 'provider_reported', 'derived', 'inferred', 'stale', 'unavailable', 'conflicting')),
  foreign key (chain, mint_address) references tokens (chain, mint_address)
);
create index if not exists metric_snapshots_mint_time_idx
  on metric_snapshots (chain, mint_address, observed_at desc);

create table if not exists score_history (
  id bigint generated always as identity primary key,
  chain text not null default 'solana',
  mint_address text not null,
  assessed_at timestamptz not null default now(),
  market_health numeric,
  growth_potential numeric,
  risk_exposure numeric,
  data_confidence numeric,
  coverage numeric,
  scoring_version text not null default 'v0.1',
  foreign key (chain, mint_address) references tokens (chain, mint_address)
);

create table if not exists badge_states (
  id bigint generated always as identity primary key,
  chain text not null default 'solana',
  mint_address text not null,
  assessed_at timestamptz not null default now(),
  badge text not null check (badge in ('green', 'yellow', 'red', 'grey')),
  reason_codes text[] not null default '{}',
  critical_flags text[] not null default '{}',
  is_stale boolean not null default false,
  badge_rules_version text not null default 'v0.1',
  score_history_id bigint references score_history (id),
  foreign key (chain, mint_address) references tokens (chain, mint_address)
);
create index if not exists badge_states_mint_time_idx
  on badge_states (chain, mint_address, assessed_at desc);

create table if not exists assessment_ledger (
  id bigint generated always as identity primary key,
  chain text not null default 'solana',
  mint_address text not null,
  assessed_at timestamptz not null default now(),
  badge text not null,
  scoring_version text not null,
  horizon_days int not null check (horizon_days in (1, 7, 14, 30)),
  maturity_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'evaluated')),
  outcome_class text,
  evaluated_at timestamptz,
  foreign key (chain, mint_address) references tokens (chain, mint_address)
);
