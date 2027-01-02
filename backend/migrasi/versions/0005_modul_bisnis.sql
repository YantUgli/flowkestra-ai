-- Dibuat dari model SQLAlchemy di app/db/models*.py, yang berasal dari modul bisnis Flowkestra v2.

CREATE TABLE builder_gap_tickets (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64),
	title VARCHAR(200) NOT NULL,
	module VARCHAR(64) NOT NULL,
	severity VARCHAR(24) NOT NULL,
	status VARCHAR(24) NOT NULL,
	screen_path VARCHAR(240),
	user_goal TEXT NOT NULL,
	what_agent_tried TEXT NOT NULL,
	missing_capability TEXT NOT NULL,
	suggested_fix TEXT,
	dev_notes TEXT,
	reported_by_agent_name VARCHAR(120) NOT NULL,
	is_standing BOOLEAN NOT NULL,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id)
);

CREATE TABLE saas_admin_users (
	id VARCHAR(64) NOT NULL,
	user_id VARCHAR(64) NOT NULL,
	email VARCHAR(200) NOT NULL,
	role VARCHAR(32) NOT NULL,
	created_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT uq_saas_admin_email UNIQUE (email)
);

CREATE TABLE saas_audit_logs (
	id VARCHAR(64) NOT NULL,
	action VARCHAR(64) NOT NULL,
	admin_email VARCHAR(200) NOT NULL,
	summary VARCHAR(300) NOT NULL,
	target_id VARCHAR(120) NOT NULL,
	created_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id)
);

CREATE TABLE saas_business_meta (
	workspace_id VARCHAR(64) NOT NULL,
	plan_slug VARCHAR(64) NOT NULL,
	status VARCHAR(32) NOT NULL,
	credit_balance INTEGER NOT NULL,
	lifetime_spent INTEGER NOT NULL,
	monthly_allowance INTEGER NOT NULL,
	days_remaining INTEGER,
	ends_at VARCHAR(40),
	retention_until VARCHAR(40),
	owner_name VARCHAR(120),
	owner_email VARCHAR(200),
	owner_phone VARCHAR(40),
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (workspace_id)
);

CREATE TABLE saas_credit_packs (
	id VARCHAR(64) NOT NULL,
	name VARCHAR(120) NOT NULL,
	credits INTEGER NOT NULL,
	price_cents INTEGER NOT NULL,
	is_active BOOLEAN NOT NULL,
	is_public BOOLEAN NOT NULL,
	sort_order INTEGER NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id)
);

CREATE TABLE saas_orders (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	workspace_name VARCHAR(160) NOT NULL,
	owner_name VARCHAR(120) NOT NULL,
	owner_email VARCHAR(200) NOT NULL,
	kind VARCHAR(32) NOT NULL,
	plan_slug VARCHAR(64),
	interval VARCHAR(16),
	credits_amount INTEGER,
	amount_cents INTEGER NOT NULL,
	status VARCHAR(32) NOT NULL,
	invoice_number VARCHAR(64),
	reference_code VARCHAR(80),
	proof_note TEXT,
	proof_url VARCHAR(500),
	rejection_reason TEXT,
	created_at VARCHAR(40) NOT NULL,
	reviewed_at VARCHAR(40),
	PRIMARY KEY (id)
);

CREATE TABLE saas_plans (
	id VARCHAR(64) NOT NULL,
	slug VARCHAR(64) NOT NULL,
	name VARCHAR(120) NOT NULL,
	tagline VARCHAR(240) NOT NULL,
	monthly_cents INTEGER,
	yearly_monthly_cents INTEGER,
	trial_days INTEGER NOT NULL,
	included_credits INTEGER NOT NULL,
	limits_json JSON NOT NULL,
	features_json JSON NOT NULL,
	is_active BOOLEAN NOT NULL,
	is_public BOOLEAN NOT NULL,
	highlight BOOLEAN NOT NULL,
	sort_order INTEGER NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT uq_saas_plan_slug UNIQUE (slug)
);

CREATE TABLE saas_platform_secrets (
	key VARCHAR(80) NOT NULL,
	encrypted_value TEXT NOT NULL,
	masked_hint VARCHAR(32) NOT NULL,
	updated_by_email VARCHAR(200),
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (key)
);

CREATE TABLE saas_platform_settings (
	id VARCHAR(32) NOT NULL,
	settings_json JSON NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id)
);

CREATE TABLE users (
	id VARCHAR(64) NOT NULL,
	name VARCHAR(120),
	image VARCHAR(500),
	email VARCHAR(160),
	email_verification_time BIGINT,
	phone VARCHAR(40),
	phone_verification_time BIGINT,
	is_anonymous BOOLEAN,
	token_identifier VARCHAR(200),
	created_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (token_identifier)
);
CREATE INDEX ix_users_email ON users (email);
CREATE INDEX ix_users_phone ON users (phone);

CREATE TABLE auth_accounts (
	id VARCHAR(64) NOT NULL,
	user_id VARCHAR(64) NOT NULL,
	provider VARCHAR(40) NOT NULL,
	provider_account_id VARCHAR(200) NOT NULL,
	secret_hash VARCHAR(300),
	email_verified VARCHAR(40),
	PRIMARY KEY (id),
	CONSTRAINT uq_auth_provider_account UNIQUE (provider, provider_account_id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_auth_accounts_user_provider ON auth_accounts (user_id, provider);

CREATE TABLE auth_sessions (
	id VARCHAR(64) NOT NULL,
	user_id VARCHAR(64) NOT NULL,
	token_hash VARCHAR(128) NOT NULL,
	expires_at BIGINT NOT NULL,
	created_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX ix_auth_sessions_token_hash ON auth_sessions (token_hash);
CREATE INDEX ix_auth_sessions_user_id ON auth_sessions (user_id);

CREATE TABLE auth_verification_codes (
	id VARCHAR(64) NOT NULL,
	user_id VARCHAR(64) NOT NULL,
	email VARCHAR(160) NOT NULL,
	code_hash VARCHAR(128) NOT NULL,
	expires_at BIGINT NOT NULL,
	used_at BIGINT,
	PRIMARY KEY (id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_auth_verification_email ON auth_verification_codes (email);

CREATE TABLE support_feedback_archives (
	id VARCHAR(64) NOT NULL,
	user_id VARCHAR(64) NOT NULL,
	title VARCHAR(160) NOT NULL,
	content TEXT NOT NULL,
	entry_count INTEGER NOT NULL,
	attachments JSON,
	archived_at FLOAT NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_support_feedback_archives_user_ts ON support_feedback_archives (user_id, archived_at);

CREATE TABLE support_feedback_docs (
	id VARCHAR(64) NOT NULL,
	user_id VARCHAR(64) NOT NULL,
	content TEXT NOT NULL,
	entry_count INTEGER NOT NULL,
	attachments JSON,
	updated_at FLOAT NOT NULL,
	last_appended_at FLOAT,
	PRIMARY KEY (id),
	UNIQUE (user_id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_support_feedback_docs_user ON support_feedback_docs (user_id);

CREATE TABLE user_settings (
	id VARCHAR(64) NOT NULL,
	user_id VARCHAR(64) NOT NULL,
	display_name VARCHAR(80),
	timezone VARCHAR(64),
	language VARCHAR(16) NOT NULL,
	density VARCHAR(16) NOT NULL,
	avatar_color VARCHAR(32) NOT NULL,
	notifications JSON NOT NULL,
	adapt_to_personal_style BOOLEAN,
	pending_email VARCHAR(160),
	pending_email_code_hash VARCHAR(128),
	pending_email_expires_at BIGINT,
	PRIMARY KEY (id),
	CONSTRAINT ck_user_settings_density CHECK (density IN ('comfortable','compact')),
	UNIQUE (user_id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE workspaces (
	id VARCHAR(64) NOT NULL,
	name VARCHAR(120) NOT NULL,
	owner_id VARCHAR(64) NOT NULL,
	industry VARCHAR(120),
	customer_type VARCHAR(16),
	enabled_modules JSON,
	tab_labels JSON,
	suspended_at VARCHAR(40),
	suspended_reason VARCHAR(300),
	data_retained_until VARCHAR(40),
	retention_extended_by VARCHAR(64),
	deleted_at VARCHAR(40),
	deleted_by VARCHAR(64),
	created_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_workspaces_customer_type CHECK (customer_type IS NULL OR customer_type IN ('b2c','b2b','both')),
	FOREIGN KEY(owner_id) REFERENCES users (id) ON DELETE RESTRICT,
	FOREIGN KEY(retention_extended_by) REFERENCES users (id) ON DELETE SET NULL,
	FOREIGN KEY(deleted_by) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX ix_workspaces_name ON workspaces (name);
CREATE INDEX ix_workspaces_owner_id ON workspaces (owner_id);

CREATE TABLE agent_docs (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	agent_id VARCHAR(64) NOT NULL,
	title VARCHAR(120) NOT NULL,
	storage_key VARCHAR(240),
	file_name VARCHAR(240),
	mime_type VARCHAR(120),
	file_size INTEGER,
	summary VARCHAR(400),
	visibility VARCHAR(16),
	access_scope VARCHAR(16),
	department VARCHAR(100),
	source_room_id VARCHAR(64),
	char_count INTEGER NOT NULL,
	chunk_count INTEGER NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_agent_docs_agent ON agent_docs (agent_id);
CREATE INDEX ix_agent_docs_workspace ON agent_docs (workspace_id);

CREATE TABLE agent_memories (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	agent_id VARCHAR(64) NOT NULL,
	text VARCHAR(500) NOT NULL,
	kind VARCHAR(32),
	status VARCHAR(20),
	rationale VARCHAR(600),
	alternatives JSON,
	valid_from VARCHAR(40),
	valid_until VARCHAR(40),
	review_after VARCHAR(40),
	superseded_at VARCHAR(40),
	superseded_by VARCHAR(64),
	confidence FLOAT,
	source_room_name VARCHAR(120),
	source_quote VARCHAR(400),
	retracted_reason VARCHAR(300),
	retracted_by VARCHAR(64),
	reviewed_at VARCHAR(40),
	access_scope VARCHAR(16),
	updated_at VARCHAR(40),
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(retracted_by) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX ix_agent_memories_agent ON agent_memories (agent_id);
CREATE INDEX ix_agent_memories_workspace ON agent_memories (workspace_id);

CREATE TABLE agents (
	id VARCHAR(96) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	name VARCHAR(120) NOT NULL,
	role VARCHAR(120) NOT NULL,
	role_title VARCHAR(120) NOT NULL,
	system_role VARCHAR(40),
	scope VARCHAR(32) NOT NULL,
	description TEXT NOT NULL,
	instructions TEXT NOT NULL,
	personality VARCHAR(240) NOT NULL,
	color VARCHAR(32) NOT NULL,
	is_gia BOOLEAN NOT NULL,
	enabled BOOLEAN NOT NULL,
	model VARCHAR(64) NOT NULL,
	max_runs_per_day INTEGER NOT NULL,
	max_steps_per_run INTEGER NOT NULL,
	tags_json JSON NOT NULL,
	starter_prompts_json JSON NOT NULL,
	duties_json JSON NOT NULL,
	can_do_alone_json JSON NOT NULL,
	escalate_when_json JSON NOT NULL,
	skills_json JSON NOT NULL,
	integrations_json JSON NOT NULL,
	guardrails_json JSON NOT NULL,
	traits_json JSON NOT NULL,
	config_json JSON NOT NULL,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_agents_workspace ON agents (workspace_id);

CREATE TABLE brief_templates (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	slug VARCHAR(80) NOT NULL,
	title VARCHAR(160) NOT NULL,
	summary TEXT NOT NULL,
	brief_type VARCHAR(32) NOT NULL,
	pinned BOOLEAN NOT NULL,
	is_built_in BOOLEAN NOT NULL,
	groups JSON NOT NULL,
	created_by VARCHAR(80),
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_brief_templates_type CHECK (brief_type IN ('landing_page','pitch_deck','social_posts','blog_article','youtube_script','campaign_broadcast','custom')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_brief_templates_workspace ON brief_templates (workspace_id);
CREATE INDEX ix_brief_templates_ws_slug ON brief_templates (workspace_id, slug);

CREATE TABLE campaign_templates (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	slug VARCHAR(80) NOT NULL,
	title VARCHAR(160) NOT NULL,
	summary TEXT NOT NULL,
	default_goal TEXT,
	pinned BOOLEAN NOT NULL,
	is_built_in BOOLEAN NOT NULL,
	deliverables JSON NOT NULL,
	created_by VARCHAR(80),
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_campaign_templates_workspace ON campaign_templates (workspace_id);
CREATE INDEX ix_campaign_templates_ws_slug ON campaign_templates (workspace_id, slug);

CREATE TABLE company_brand_kit (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	company_name VARCHAR(160) NOT NULL,
	tagline VARCHAR(240),
	logo_url VARCHAR(500),
	logo_light_storage_id VARCHAR(240),
	logo_light_url VARCHAR(500),
	logo_dark_storage_id VARCHAR(240),
	logo_dark_url VARCHAR(500),
	address TEXT,
	phone VARCHAR(60),
	email VARCHAR(160),
	website VARCHAR(300),
	tax_id VARCHAR(80),
	bank_details TEXT,
	signature_name VARCHAR(120),
	signature_title VARCHAR(120),
	accent_color VARCHAR(32),
	brand_voice_tone VARCHAR(20),
	brand_voice_notes TEXT,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_brand_kit_voice CHECK (brand_voice_tone IS NULL OR brand_voice_tone IN ('friendly','professional','casual','executive')),
	CONSTRAINT uq_brand_kit_workspace UNIQUE (workspace_id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);

CREATE TABLE company_doc_templates (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	kind VARCHAR(20) NOT NULL,
	name VARCHAR(120) NOT NULL,
	prefix VARCHAR(12) NOT NULL,
	currency VARCHAR(8) NOT NULL,
	tax_rate FLOAT NOT NULL,
	validity_days INTEGER NOT NULL,
	header_title VARCHAR(120) NOT NULL,
	intro_text TEXT NOT NULL,
	terms_text TEXT NOT NULL,
	footer_note TEXT NOT NULL,
	cover_message_template TEXT NOT NULL,
	is_default BOOLEAN NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	design_html TEXT,
	design_css TEXT,
	design_google_fonts JSON,
	layout_preset VARCHAR(40),
	design_status VARCHAR(16),
	published_html TEXT,
	published_css TEXT,
	published_google_fonts JSON,
	sample_merge_values JSON,
	draft_updated_at VARCHAR(40),
	published_at VARCHAR(40),
	published_by VARCHAR(120),
	PRIMARY KEY (id),
	CONSTRAINT ck_doc_tpl_kind CHECK (kind IN ('quotation','invoice','letter','proposal')),
	CONSTRAINT ck_doc_tpl_design_status CHECK (design_status IS NULL OR design_status IN ('classic','draft','published')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_doc_templates_workspace ON company_doc_templates (workspace_id);

CREATE TABLE company_memories (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	text VARCHAR(500) NOT NULL,
	kind VARCHAR(32),
	status VARCHAR(20),
	rationale VARCHAR(600),
	alternatives JSON,
	valid_from VARCHAR(40),
	valid_until VARCHAR(40),
	review_after VARCHAR(40),
	source_room_id VARCHAR(64),
	source_room_name VARCHAR(120),
	source_session_key VARCHAR(120),
	source_quote VARCHAR(400),
	confidence FLOAT,
	access_scope VARCHAR(16),
	department VARCHAR(100),
	decided_by_name VARCHAR(120),
	superseded_at VARCHAR(40),
	superseded_by VARCHAR(64),
	retracted_reason VARCHAR(300),
	retracted_by VARCHAR(64),
	reviewed_at VARCHAR(40),
	approved_by VARCHAR(64),
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40),
	embedding TEXT,
	PRIMARY KEY (id),
	CONSTRAINT ck_company_memories_status CHECK (status IS NULL OR status IN ('proposed','active','superseded','retracted','expired')),
	CONSTRAINT ck_company_memories_scope CHECK (access_scope IS NULL OR access_scope IN ('private','restricted','team','org')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(retracted_by) REFERENCES users (id) ON DELETE SET NULL,
	FOREIGN KEY(approved_by) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX ix_company_memories_workspace ON company_memories (workspace_id);
CREATE INDEX ix_company_memories_ws_session ON company_memories (workspace_id, source_session_key);
CREATE INDEX ix_company_memories_ws_status ON company_memories (workspace_id, status);

CREATE TABLE company_rules (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	title VARCHAR(100) NOT NULL,
	text VARCHAR(1000) NOT NULL,
	enabled BOOLEAN NOT NULL,
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_company_rules_workspace ON company_rules (workspace_id);

CREATE TABLE competency_checks (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	agent_id VARCHAR(64) NOT NULL,
	question VARCHAR(400) NOT NULL,
	expected_keywords JSON NOT NULL,
	should_abstain BOOLEAN NOT NULL,
	last_status VARCHAR(16),
	last_answer TEXT,
	last_reason VARCHAR(300),
	last_checked_at VARCHAR(40),
	is_demo BOOLEAN,
	PRIMARY KEY (id),
	CONSTRAINT ck_competency_checks_status CHECK (last_status IS NULL OR last_status IN ('pass','fail','running')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_competency_checks_workspace ON competency_checks (workspace_id);

CREATE TABLE crm_catalog_items (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	name VARCHAR(160) NOT NULL,
	category VARCHAR(80),
	price FLOAT NOT NULL,
	currency VARCHAR(12) NOT NULL,
	deposit_percent FLOAT,
	description TEXT,
	brochure_url VARCHAR(500),
	active BOOLEAN NOT NULL,
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_crm_catalog_workspace ON crm_catalog_items (workspace_id);

CREATE TABLE crm_chatbot_widgets (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	name VARCHAR(120) NOT NULL,
	slug VARCHAR(80) NOT NULL,
	agent_id VARCHAR(64),
	status VARCHAR(16) NOT NULL,
	welcome_message TEXT NOT NULL,
	proactive_greeting VARCHAR(200),
	proactive_delay_seconds INTEGER,
	starter_prompts JSON,
	lead_capture_enabled BOOLEAN NOT NULL,
	whatsapp_handoff_phone VARCHAR(32),
	design JSON NOT NULL,
	session_count INTEGER NOT NULL,
	message_count INTEGER NOT NULL,
	lead_count INTEGER NOT NULL,
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_crm_chatbot_status CHECK (status IN ('active','paused')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	UNIQUE (slug)
);
CREATE INDEX ix_crm_chatbot_workspace ON crm_chatbot_widgets (workspace_id);

CREATE TABLE crm_companies (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	name VARCHAR(120) NOT NULL,
	normalized_name VARCHAR(160) NOT NULL,
	domain VARCHAR(160),
	industry VARCHAR(120),
	size VARCHAR(60),
	website VARCHAR(300),
	phone VARCHAR(32),
	address VARCHAR(400),
	notes TEXT,
	tags JSON NOT NULL,
	assigned_to VARCHAR(64),
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(assigned_to) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX ix_crm_companies_workspace ON crm_companies (workspace_id);
CREATE INDEX ix_crm_companies_ws_domain ON crm_companies (workspace_id, domain);
CREATE INDEX ix_crm_companies_ws_normalized ON crm_companies (workspace_id, normalized_name);

CREATE TABLE crm_pipelines (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	name VARCHAR(120) NOT NULL,
	stages JSON NOT NULL,
	is_default BOOLEAN NOT NULL,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_crm_pipelines_workspace ON crm_pipelines (workspace_id);

CREATE TABLE crm_quick_replies (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	shortcut VARCHAR(60) NOT NULL,
	title VARCHAR(120) NOT NULL,
	body TEXT NOT NULL,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_crm_quick_replies_workspace ON crm_quick_replies (workspace_id);

CREATE TABLE crm_rotator_links (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	name VARCHAR(120) NOT NULL,
	slug VARCHAR(80) NOT NULL,
	mode VARCHAR(24) NOT NULL,
	status VARCHAR(16) NOT NULL,
	company_channel_id VARCHAR(64),
	company_phone VARCHAR(32),
	operators JSON NOT NULL,
	message_template TEXT,
	widget_design JSON,
	tracking JSON,
	next_operator_index INTEGER NOT NULL,
	clicks INTEGER NOT NULL,
	is_demo BOOLEAN,
	created_by VARCHAR(64),
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_crm_rotator_mode CHECK (mode IN ('round_robin','random','sequential')),
	CONSTRAINT ck_crm_rotator_status CHECK (status IN ('active','paused')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	UNIQUE (slug),
	FOREIGN KEY(created_by) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX ix_crm_rotator_workspace ON crm_rotator_links (workspace_id);

CREATE TABLE crm_settings (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	escalation_keywords JSON NOT NULL,
	campaign_capture_enabled BOOLEAN,
	campaign_trigger_keywords JSON,
	auto_create_contacts BOOLEAN NOT NULL,
	default_currency VARCHAR(12) NOT NULL,
	device_alert_enabled BOOLEAN,
	device_alert_numbers JSON,
	device_alert_wait_seconds INTEGER,
	device_alert_cooldown_minutes INTEGER,
	last_device_alert_at VARCHAR(40),
	broadcast_interval_seconds INTEGER,
	broadcast_jitter_enabled BOOLEAN,
	broadcast_daily_limit_enabled BOOLEAN,
	broadcast_daily_limit INTEGER,
	broadcast_daily_sent_count INTEGER,
	broadcast_sent_day VARCHAR(20),
	restrict_sales_to_assigned BOOLEAN,
	sla_reassign_minutes INTEGER,
	meta_pixel_id VARCHAR(64),
	ga4_measurement_id VARCHAR(64),
	tiktok_pixel_id VARCHAR(64),
	webhook_url VARCHAR(500),
	whatsapp_receiving_enabled BOOLEAN,
	tag_definitions JSON,
	contact_field_definitions JSON,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (workspace_id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);

CREATE TABLE decision_lineage (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	user_id VARCHAR(64),
	actor_name VARCHAR(120) NOT NULL,
	agent_id VARCHAR(64),
	agent_name VARCHAR(120),
	room_id VARCHAR(64),
	action VARCHAR(60) NOT NULL,
	summary VARCHAR(240) NOT NULL,
	outcome VARCHAR(24) NOT NULL,
	result_note VARCHAR(240),
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_decision_lineage_outcome CHECK (outcome IN ('allowed','blocked','needs_approval','error')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX ix_decision_lineage_workspace ON decision_lineage (workspace_id);

CREATE TABLE discovery_sessions (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	room_id VARCHAR(64),
	user_id VARCHAR(64) NOT NULL,
	mode VARCHAR(16) NOT NULL,
	subject_name VARCHAR(160) NOT NULL,
	seed_url VARCHAR(500),
	seed_notes TEXT,
	extracted_context TEXT,
	messages JSON NOT NULL,
	status VARCHAR(20) NOT NULL,
	error TEXT,
	draft_title VARCHAR(160),
	draft_summary TEXT,
	draft_markdown TEXT,
	saved_doc_id VARCHAR(64),
	saved_canvas_item_id VARCHAR(64),
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_discovery_sessions_mode CHECK (mode IN ('company','client')),
	CONSTRAINT ck_discovery_sessions_status CHECK (status IN ('interviewing','streaming','synthesizing','ready','saved','error')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_discovery_sessions_room ON discovery_sessions (room_id);
CREATE INDEX ix_discovery_sessions_ws_mode ON discovery_sessions (workspace_id, mode);

CREATE TABLE foundation_cards (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	stage_id VARCHAR(60) NOT NULL,
	card_key VARCHAR(80) NOT NULL,
	content TEXT NOT NULL,
	status VARCHAR(20) NOT NULL,
	source_kind VARCHAR(32),
	updated_by VARCHAR(80),
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_foundation_cards_status CHECK (status IN ('draft','synced')),
	CONSTRAINT uq_foundation_cards_ws_card UNIQUE (workspace_id, card_key),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_foundation_cards_ws_stage ON foundation_cards (workspace_id, stage_id);

CREATE TABLE growth_checklist_items (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	scope_key VARCHAR(80) NOT NULL,
	item_id VARCHAR(80) NOT NULL,
	status VARCHAR(20) NOT NULL,
	progress_pct FLOAT,
	doc_title VARCHAR(160),
	note TEXT,
	link_url VARCHAR(500),
	updated_by VARCHAR(80),
	is_demo BOOLEAN,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_growth_checklist_status CHECK (status IN ('todo','in_progress','done','na')),
	CONSTRAINT uq_growth_checklist_ws_scope_item UNIQUE (workspace_id, scope_key, item_id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_growth_checklist_ws_scope ON growth_checklist_items (workspace_id, scope_key);

CREATE TABLE knowledge_docs (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	title VARCHAR(120) NOT NULL,
	storage_key VARCHAR(240),
	file_name VARCHAR(240),
	mime_type VARCHAR(120),
	file_size INTEGER,
	summary VARCHAR(400),
	visibility VARCHAR(16),
	access_scope VARCHAR(16),
	department VARCHAR(100),
	source_room_id VARCHAR(64),
	char_count INTEGER NOT NULL,
	chunk_count INTEGER NOT NULL,
	is_demo BOOLEAN,
	content TEXT,
	icon VARCHAR(40),
	is_favorite BOOLEAN,
	updated_at VARCHAR(40),
	source_kind VARCHAR(32),
	foundation_stage_id VARCHAR(64),
	foundation_room_id VARCHAR(64),
	foundation_canvas_item_id VARCHAR(64),
	strategy_section_key VARCHAR(80),
	strategy_session_id VARCHAR(64),
	promoted_module VARCHAR(64),
	PRIMARY KEY (id),
	CONSTRAINT ck_knowledge_docs_visibility CHECK (visibility IS NULL OR visibility IN ('internal','external')),
	CONSTRAINT ck_knowledge_docs_scope CHECK (access_scope IS NULL OR access_scope IN ('private','restricted','team','org')),
	CONSTRAINT ck_knowledge_docs_source_kind CHECK (source_kind IS NULL OR source_kind IN ('manual','foundation','strategy_report','strategy_session')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_knowledge_docs_workspace ON knowledge_docs (workspace_id);
CREATE INDEX ix_knowledge_docs_ws_foundation ON knowledge_docs (workspace_id, foundation_stage_id);
CREATE INDEX ix_knowledge_docs_ws_session ON knowledge_docs (workspace_id, strategy_session_id);
CREATE INDEX ix_knowledge_docs_ws_strategy ON knowledge_docs (workspace_id, strategy_section_key);

CREATE TABLE knowledge_settings (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	rag_enabled BOOLEAN NOT NULL,
	top_k INTEGER NOT NULL,
	memory_enabled BOOLEAN NOT NULL,
	max_memories INTEGER NOT NULL,
	review_days_decision INTEGER,
	review_days_fact INTEGER,
	review_days_preference INTEGER,
	auto_activate_confidence FLOAT,
	PRIMARY KEY (id),
	UNIQUE (workspace_id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);

CREATE TABLE marketing_campaigns (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	name VARCHAR(160) NOT NULL,
	slug VARCHAR(80) NOT NULL,
	report_subtitle VARCHAR(240),
	goal TEXT,
	offer_summary TEXT,
	status VARCHAR(20) NOT NULL,
	room_id VARCHAR(64),
	proposed_deliverables JSON NOT NULL,
	plan_updated_at VARCHAR(40),
	funnel_blueprint VARCHAR(60),
	master_brief JSON,
	funnel_steps JSON,
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_mkt_campaigns_status CHECK (status IN ('draft','active','completed')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_mkt_campaigns_workspace ON marketing_campaigns (workspace_id);
CREATE INDEX ix_mkt_campaigns_ws_slug ON marketing_campaigns (workspace_id, slug);

CREATE TABLE marketing_recommendations (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	dedup_key VARCHAR(160) NOT NULL,
	kind VARCHAR(40) NOT NULL,
	severity VARCHAR(12) NOT NULL,
	title VARCHAR(160) NOT NULL,
	summary TEXT NOT NULL,
	evidence TEXT NOT NULL,
	target_tab VARCHAR(32),
	target_room_id VARCHAR(64),
	action_label VARCHAR(80) NOT NULL,
	suggested_prompt TEXT,
	status VARCHAR(16) NOT NULL,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	resolved_at VARCHAR(40),
	PRIMARY KEY (id),
	CONSTRAINT ck_mkt_recs_severity CHECK (severity IN ('high','medium','low')),
	CONSTRAINT ck_mkt_recs_status CHECK (status IN ('open','accepted','dismissed')),
	CONSTRAINT uq_mkt_recs_ws_dedup UNIQUE (workspace_id, dedup_key),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_mkt_recs_workspace ON marketing_recommendations (workspace_id);

CREATE TABLE marketing_strategy_reports (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	room_id VARCHAR(64),
	status VARCHAR(20) NOT NULL,
	source_website_url VARCHAR(500),
	source_social_handle VARCHAR(120),
	source_vault_doc_ids JSON,
	source_uploaded_docs JSON,
	quick_answers JSON,
	last_scanned_at VARCHAR(40),
	last_scan_error TEXT,
	scan_progress_label VARCHAR(160),
	report_updated_at VARCHAR(40),
	business_summary JSON,
	market_competitors JSON,
	icp_offer JSON,
	canvas JSON,
	channels_quick_wins JSON,
	synced_foundation_stages JSON,
	locked_sections JSON,
	status_before_scan VARCHAR(20),
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_mkt_strategy_reports_status CHECK (status IN ('empty','scanning','draft','approved')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_mkt_strategy_reports_workspace ON marketing_strategy_reports (workspace_id);

CREATE TABLE notifications (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	user_id VARCHAR(64) NOT NULL,
	kind VARCHAR(32) NOT NULL,
	title VARCHAR(140) NOT NULL,
	summary VARCHAR(320) NOT NULL,
	route VARCHAR(260) NOT NULL,
	agent_id VARCHAR(64),
	conversation_id VARCHAR(64),
	trigger_run_id VARCHAR(64),
	read_at BIGINT,
	created_at BIGINT NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_notifications_kind CHECK (kind IN ('human_handoff','trigger_approval','trigger_completed','memory_review','social_post_reminder','social_post_failed')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_notifications_ws_conversation ON notifications (workspace_id, conversation_id);
CREATE INDEX ix_notifications_ws_user_created ON notifications (workspace_id, user_id, created_at);

CREATE TABLE room_messages (
	id VARCHAR(120) NOT NULL,
	room_id VARCHAR(120) NOT NULL,
	thread_id VARCHAR(120),
	workspace_id VARCHAR(64) NOT NULL,
	sender_type VARCHAR(16) NOT NULL,
	sender_name VARCHAR(120) NOT NULL,
	sender_color VARCHAR(32),
	sender_user_id VARCHAR(64),
	agent_id VARCHAR(96),
	content TEXT NOT NULL,
	status VARCHAR(24) NOT NULL,
	model_used VARCHAR(80),
	tokens_used INTEGER NOT NULL,
	created_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_room_messages_room_thread ON room_messages (room_id, thread_id);

CREATE TABLE room_threads (
	id VARCHAR(120) NOT NULL,
	room_id VARCHAR(120) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	title VARCHAR(160) NOT NULL,
	area_key VARCHAR(64) NOT NULL,
	status VARCHAR(32) NOT NULL,
	pinned BOOLEAN NOT NULL DEFAULT false,
	follow_across_pages BOOLEAN NOT NULL DEFAULT false,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_room_threads_room ON room_threads (room_id);

CREATE TABLE rooms (
	id VARCHAR(120) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	name VARCHAR(160) NOT NULL,
	description TEXT NOT NULL,
	status VARCHAR(32) NOT NULL,
	owner_type VARCHAR(32) NOT NULL,
	room_kind VARCHAR(32) NOT NULL,
	area_key VARCHAR(64),
	department VARCHAR(64),
	client_name VARCHAR(160),
	details_json JSON NOT NULL,
	participant_agent_ids_json JSON NOT NULL,
	participant_user_ids_json JSON NOT NULL,
	last_message_at VARCHAR(40) NOT NULL,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_rooms_workspace ON rooms (workspace_id);

CREATE TABLE social_custom_templates (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	name VARCHAR(120) NOT NULL,
	category VARCHAR(60) NOT NULL,
	replaces_built_in_id VARCHAR(80),
	image_storage_id VARCHAR(240),
	default_background_color VARCHAR(32) NOT NULL,
	default_text_color VARCHAR(32) NOT NULL,
	default_accent_color VARCHAR(32) NOT NULL,
	elements JSON,
	aspect_ratio VARCHAR(8) NOT NULL,
	created_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_social_custom_tpl_ratio CHECK (aspect_ratio IN ('1:1','4:5','9:16','16:9')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_social_custom_tpl_workspace ON social_custom_templates (workspace_id);

CREATE TABLE social_posting_plans (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	timezone VARCHAR(64),
	weekly_targets JSON NOT NULL,
	pillar_mix JSON NOT NULL,
	preferred_hours JSON,
	reminders JSON,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT uq_social_posting_plans_ws UNIQUE (workspace_id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);

CREATE TABLE social_style_references (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	name VARCHAR(120) NOT NULL,
	source_type VARCHAR(24) NOT NULL,
	source_url VARCHAR(500),
	image_storage_id VARCHAR(240),
	palette JSON NOT NULL,
	vibe VARCHAR(200) NOT NULL,
	typography_style VARCHAR(200) NOT NULL,
	layout_notes TEXT NOT NULL,
	created_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_social_style_ref_src CHECK (source_type IN ('pinterest_url','upload')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_social_style_ref_workspace ON social_style_references (workspace_id);

CREATE TABLE sops (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	title VARCHAR(120) NOT NULL,
	department VARCHAR(100),
	status VARCHAR(16) NOT NULL,
	visibility VARCHAR(16),
	body TEXT NOT NULL,
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_sops_status CHECK (status IN ('draft','active')),
	CONSTRAINT ck_sops_visibility CHECK (visibility IS NULL OR visibility IN ('internal','external')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_sops_workspace ON sops (workspace_id);

CREATE TABLE strategy_references (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	kind VARCHAR(16) NOT NULL,
	title VARCHAR(160) NOT NULL,
	source_url VARCHAR(500),
	file_name VARCHAR(240),
	file_size INTEGER,
	summary TEXT NOT NULL,
	content TEXT NOT NULL,
	status VARCHAR(16) NOT NULL,
	error_message TEXT,
	created_by VARCHAR(64),
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_strategy_refs_kind CHECK (kind IN ('website','file')),
	CONSTRAINT ck_strategy_refs_status CHECK (status IN ('scanning','ready','error')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(created_by) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX ix_strategy_references_workspace ON strategy_references (workspace_id);

CREATE TABLE strategy_sessions (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	template_slug VARCHAR(80),
	title VARCHAR(160) NOT NULL,
	summary TEXT NOT NULL,
	report_subtitle VARCHAR(240),
	rationale TEXT,
	cycle_stage VARCHAR(24) NOT NULL,
	scope VARCHAR(16) NOT NULL,
	campaign_room_id VARCHAR(64),
	source_kind VARCHAR(20) NOT NULL,
	schedule VARCHAR(16),
	status VARCHAR(16) NOT NULL,
	groups JSON NOT NULL,
	created_by VARCHAR(80),
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_strategy_sessions_stage CHECK (cycle_stage IN ('research','strategy','creation','execution','reporting')),
	CONSTRAINT ck_strategy_sessions_scope CHECK (scope IN ('company','campaign')),
	CONSTRAINT ck_strategy_sessions_src CHECK (source_kind IN ('template','ai_custom','scheduled')),
	CONSTRAINT ck_strategy_sessions_status CHECK (status IN ('draft','synced','archived')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_strategy_sessions_ws_tpl ON strategy_sessions (workspace_id, template_slug);
CREATE INDEX ix_strategy_sessions_ws_updated ON strategy_sessions (workspace_id, updated_at);

CREATE TABLE strategy_templates (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	slug VARCHAR(80) NOT NULL,
	title VARCHAR(160) NOT NULL,
	summary TEXT NOT NULL,
	cycle_stage VARCHAR(24) NOT NULL,
	scope VARCHAR(16) NOT NULL,
	schedule VARCHAR(16) NOT NULL,
	next_run_at BIGINT,
	last_run_at VARCHAR(40),
	pinned BOOLEAN NOT NULL,
	is_built_in BOOLEAN NOT NULL,
	groups JSON NOT NULL,
	created_by VARCHAR(80),
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_strategy_templates_stage CHECK (cycle_stage IN ('research','strategy','creation','execution','reporting')),
	CONSTRAINT ck_strategy_templates_scope CHECK (scope IN ('company','campaign')),
	CONSTRAINT ck_strategy_templates_sched CHECK (schedule IN ('manual','weekly','monthly','quarterly')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_strategy_templates_sched_next ON strategy_templates (schedule, next_run_at);
CREATE INDEX ix_strategy_templates_workspace ON strategy_templates (workspace_id);
CREATE INDEX ix_strategy_templates_ws_slug ON strategy_templates (workspace_id, slug);

CREATE TABLE test_chat_sessions (
	id VARCHAR(120) NOT NULL,
	agent_id VARCHAR(96) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	user_id VARCHAR(64),
	title VARCHAR(160) NOT NULL,
	message_count INTEGER NOT NULL,
	last_message_at VARCHAR(40) NOT NULL,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_test_chat_sessions_agent ON test_chat_sessions (agent_id);

CREATE TABLE user_memories (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	user_id VARCHAR(64) NOT NULL,
	text VARCHAR(500) NOT NULL,
	kind VARCHAR(32),
	status VARCHAR(20),
	valid_from VARCHAR(40),
	valid_until VARCHAR(40),
	review_after VARCHAR(40),
	superseded_at VARCHAR(40),
	superseded_by VARCHAR(64),
	updated_at VARCHAR(40),
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_user_memories_ws_user ON user_memories (workspace_id, user_id);

CREATE TABLE workspace_blueprints (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	created_by VARCHAR(64) NOT NULL,
	source_summary TEXT NOT NULL,
	blueprint_json TEXT NOT NULL,
	status VARCHAR(16) NOT NULL,
	applied_sections JSON,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_ws_blueprints_status CHECK (status IN ('pending','applied','dismissed')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(created_by) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_ws_blueprints_workspace ON workspace_blueprints (workspace_id);

CREATE TABLE workspace_channels (
	id VARCHAR(120) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	scope VARCHAR(32) NOT NULL,
	label VARCHAR(120) NOT NULL,
	phone_number VARCHAR(40) NOT NULL,
	status VARCHAR(32) NOT NULL,
	is_primary BOOLEAN NOT NULL,
	channel_role VARCHAR(32) NOT NULL,
	routing_mode VARCHAR(32) NOT NULL,
	assigned_agent_id VARCHAR(96),
	department VARCHAR(64),
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_workspace_channels_workspace ON workspace_channels (workspace_id);

CREATE TABLE workspace_invites (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	token VARCHAR(128) NOT NULL,
	role VARCHAR(16) NOT NULL,
	email VARCHAR(160),
	created_by VARCHAR(64) NOT NULL,
	expires_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_workspace_invites_role CHECK (role IN ('admin','member','viewer')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(created_by) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_workspace_invites_email ON workspace_invites (email);
CREATE UNIQUE INDEX ix_workspace_invites_token ON workspace_invites (token);
CREATE INDEX ix_workspace_invites_workspace ON workspace_invites (workspace_id);

CREATE TABLE workspace_members (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	user_id VARCHAR(64) NOT NULL,
	role VARCHAR(16) NOT NULL,
	phone_number VARCHAR(32),
	last_seen_at BIGINT,
	PRIMARY KEY (id),
	CONSTRAINT uq_workspace_member UNIQUE (workspace_id, user_id),
	CONSTRAINT ck_workspace_members_role CHECK (role IN ('owner','admin','member','viewer')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_workspace_members_user ON workspace_members (user_id);

CREATE TABLE workspace_settings (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	default_model VARCHAR(16) NOT NULL,
	default_max_runs_per_day INTEGER NOT NULL,
	default_max_steps_per_run INTEGER NOT NULL,
	billing_company_name VARCHAR(160),
	billing_email VARCHAR(160),
	billing_tax_id VARCHAR(80),
	billing_address VARCHAR(400),
	business_whatsapp VARCHAR(32),
	enabled_modules JSON,
	enabled_tabs JSON,
	dismissed_area_guides JSON,
	PRIMARY KEY (id),
	CONSTRAINT ck_workspace_settings_model CHECK (default_model IN ('lite','pro')),
	UNIQUE (workspace_id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);

CREATE TABLE agent_chunks (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	agent_id VARCHAR(64) NOT NULL,
	doc_id VARCHAR(64) NOT NULL,
	title VARCHAR(120) NOT NULL,
	text TEXT NOT NULL,
	visibility VARCHAR(16),
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(doc_id) REFERENCES agent_docs (id) ON DELETE CASCADE
);
CREATE INDEX ix_agent_chunks_agent ON agent_chunks (agent_id);
CREATE INDEX ix_agent_chunks_doc ON agent_chunks (doc_id);

CREATE TABLE business_documents (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	doc_number VARCHAR(40) NOT NULL,
	kind VARCHAR(20) NOT NULL,
	template_id VARCHAR(64),
	contact_id VARCHAR(64),
	conversation_id VARCHAR(64),
	customer_name VARCHAR(160) NOT NULL,
	customer_phone VARCHAR(40),
	customer_email VARCHAR(160),
	customer_company VARCHAR(160),
	title VARCHAR(200) NOT NULL,
	items JSON NOT NULL,
	body_text TEXT,
	currency VARCHAR(8) NOT NULL,
	subtotal FLOAT NOT NULL,
	discount FLOAT NOT NULL,
	tax_rate FLOAT NOT NULL,
	tax_amount FLOAT NOT NULL,
	total FLOAT NOT NULL,
	valid_until VARCHAR(40),
	status VARCHAR(24) NOT NULL,
	drafted_by VARCHAR(120) NOT NULL,
	approved_by VARCHAR(120),
	approved_at VARCHAR(40),
	sent_at VARCHAR(40),
	source_kind VARCHAR(24),
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_bus_docs_kind CHECK (kind IN ('quotation','invoice','letter','proposal')),
	CONSTRAINT ck_bus_docs_status CHECK (status IN ('draft','waiting_approval','sent','accepted','paid','rejected','expired')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(template_id) REFERENCES company_doc_templates (id) ON DELETE SET NULL
);
CREATE INDEX ix_bus_docs_workspace ON business_documents (workspace_id);
CREATE INDEX ix_bus_docs_ws_contact ON business_documents (workspace_id, contact_id);
CREATE INDEX ix_bus_docs_ws_conv ON business_documents (workspace_id, conversation_id);

CREATE TABLE crm_booking_pages (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	page_type VARCHAR(20),
	name VARCHAR(120) NOT NULL,
	slug VARCHAR(80) NOT NULL,
	title VARCHAR(160),
	description TEXT,
	duration_minutes INTEGER NOT NULL,
	buffer_minutes INTEGER NOT NULL,
	working_days JSON NOT NULL,
	start_time VARCHAR(8) NOT NULL,
	end_time VARCHAR(8) NOT NULL,
	blocked_dates JSON,
	timezone_offset_minutes INTEGER NOT NULL,
	location_type VARCHAR(24) NOT NULL,
	location_label VARCHAR(200),
	sync_google_calendar BOOLEAN NOT NULL,
	accent_color VARCHAR(16),
	pipeline_id VARCHAR(64),
	stage_id VARCHAR(80),
	whatsapp_number VARCHAR(32),
	status VARCHAR(16) NOT NULL,
	hide_watermark BOOLEAN,
	bookings_count INTEGER NOT NULL,
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_crm_booking_pages_type CHECK (page_type IS NULL OR page_type IN ('appointment','program')),
	CONSTRAINT ck_crm_booking_pages_loc CHECK (location_type IN ('in_person','google_meet','whatsapp_call')),
	CONSTRAINT ck_crm_booking_pages_status CHECK (status IN ('active','paused')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	UNIQUE (slug),
	FOREIGN KEY(pipeline_id) REFERENCES crm_pipelines (id) ON DELETE SET NULL
);
CREATE INDEX ix_crm_booking_pages_workspace ON crm_booking_pages (workspace_id);

CREATE TABLE crm_contacts (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	name VARCHAR(160) NOT NULL,
	phone VARCHAR(32),
	email VARCHAR(160),
	company VARCHAR(120),
	company_id VARCHAR(64),
	pipeline_id VARCHAR(64) NOT NULL,
	stage_id VARCHAR(80) NOT NULL,
	deal_value FLOAT,
	currency VARCHAR(12),
	tags JSON NOT NULL,
	custom_fields JSON,
	notes TEXT,
	assigned_to VARCHAR(64),
	assigned_operator_name VARCHAR(120),
	assigned_operator_phone VARCHAR(32),
	source VARCHAR(24) NOT NULL,
	source_form_id VARCHAR(64),
	source_form_name VARCHAR(120),
	source_rotator_id VARCHAR(64),
	source_rotator_name VARCHAR(120),
	last_broadcast_id VARCHAR(64),
	last_broadcast_name VARCHAR(160),
	utm_source VARCHAR(120),
	utm_medium VARCHAR(120),
	utm_campaign VARCHAR(120),
	won_at VARCHAR(40),
	attributed_to_brain_at VARCHAR(40),
	opted_out BOOLEAN,
	opted_out_at VARCHAR(40),
	opt_out_reason VARCHAR(200),
	consent_audit JSON,
	is_demo BOOLEAN,
	last_contacted_at VARCHAR(40),
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_crm_contacts_source CHECK (source IN ('whatsapp','manual','import','form','chatbot')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(company_id) REFERENCES crm_companies (id) ON DELETE SET NULL,
	FOREIGN KEY(pipeline_id) REFERENCES crm_pipelines (id) ON DELETE CASCADE,
	FOREIGN KEY(assigned_to) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX ix_crm_contacts_pipeline_stage ON crm_contacts (pipeline_id, stage_id);
CREATE INDEX ix_crm_contacts_workspace ON crm_contacts (workspace_id);
CREATE INDEX ix_crm_contacts_ws_company ON crm_contacts (workspace_id, company_id);
CREATE INDEX ix_crm_contacts_ws_phone ON crm_contacts (workspace_id, phone);

CREATE TABLE crm_lead_forms (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	name VARCHAR(120) NOT NULL,
	slug VARCHAR(80) NOT NULL,
	title VARCHAR(160),
	description TEXT,
	status VARCHAR(16) NOT NULL,
	pipeline_id VARCHAR(64) NOT NULL,
	stage_id VARCHAR(80) NOT NULL,
	fields JSON NOT NULL,
	design JSON,
	submit_button_text VARCHAR(60),
	after_submit_action VARCHAR(20) NOT NULL,
	success_message TEXT,
	redirect_url VARCHAR(2048),
	whatsapp_number VARCHAR(32),
	whatsapp_message_template TEXT,
	whatsapp_channel_id VARCHAR(64),
	assignee_mode VARCHAR(16),
	rotation_mode VARCHAR(20),
	operators JSON,
	next_operator_index INTEGER,
	notify_agent_whatsapp BOOLEAN,
	tracking JSON,
	embed_mode VARCHAR(20),
	embed_auto_resize BOOLEAN,
	tags JSON,
	unbundled_consent JSON,
	hide_watermark BOOLEAN,
	submissions_count INTEGER NOT NULL,
	is_demo BOOLEAN,
	created_by VARCHAR(64),
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_crm_forms_status CHECK (status IN ('active','paused')),
	CONSTRAINT ck_crm_forms_after_submit CHECK (after_submit_action IN ('message','redirect','whatsapp')),
	CONSTRAINT ck_crm_forms_assignee_mode CHECK (assignee_mode IS NULL OR assignee_mode IN ('none','rotator')),
	CONSTRAINT ck_crm_forms_rotation_mode CHECK (rotation_mode IS NULL OR rotation_mode IN ('round_robin','random')),
	CONSTRAINT ck_crm_forms_embed_mode CHECK (embed_mode IS NULL OR embed_mode IN ('form_only','full_page')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	UNIQUE (slug),
	FOREIGN KEY(pipeline_id) REFERENCES crm_pipelines (id) ON DELETE CASCADE,
	FOREIGN KEY(created_by) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX ix_crm_forms_workspace ON crm_lead_forms (workspace_id);

CREATE TABLE knowledge_chunks (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	doc_id VARCHAR(64) NOT NULL,
	title VARCHAR(120) NOT NULL,
	text TEXT NOT NULL,
	visibility VARCHAR(16),
	access_scope VARCHAR(16),
	vector_key VARCHAR(120),
	embedding TEXT,
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(doc_id) REFERENCES knowledge_docs (id) ON DELETE CASCADE
);
CREATE INDEX ix_knowledge_chunks_doc ON knowledge_chunks (doc_id);
CREATE INDEX ix_knowledge_chunks_vector_key ON knowledge_chunks (workspace_id, vector_key);
CREATE INDEX ix_knowledge_chunks_workspace ON knowledge_chunks (workspace_id);

CREATE TABLE landing_pages (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	title VARCHAR(160) NOT NULL,
	slug VARCHAR(80) NOT NULL,
	status VARCHAR(20) NOT NULL,
	render_mode VARCHAR(16),
	html_content TEXT,
	css_content TEXT,
	google_fonts JSON,
	reference_url VARCHAR(500),
	reference_mode VARCHAR(16),
	floating_overlays JSON,
	campaign_id VARCHAR(64),
	template_id VARCHAR(80),
	reference_image_storage_id VARCHAR(240),
	seo_title VARCHAR(160),
	seo_description VARCHAR(320),
	og_image_storage_id VARCHAR(240),
	og_image_url VARCHAR(500),
	favicon_storage_id VARCHAR(240),
	favicon_url VARCHAR(500),
	show_navigation BOOLEAN,
	resize_in_mobile BOOLEAN,
	accent_color VARCHAR(32) NOT NULL,
	floating_chatbot_slug VARCHAR(80),
	floating_whatsapp_slug VARCHAR(80),
	sections JSON NOT NULL,
	published_snapshot JSON,
	version_snapshots JSON,
	views_count INTEGER NOT NULL,
	published_at VARCHAR(40),
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_landing_pages_status CHECK (status IN ('draft','published')),
	CONSTRAINT ck_landing_pages_render_mode CHECK (render_mode IS NULL OR render_mode IN ('canva','html')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(campaign_id) REFERENCES marketing_campaigns (id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX ix_landing_pages_slug ON landing_pages (slug);
CREATE INDEX ix_landing_pages_workspace ON landing_pages (workspace_id);

CREATE TABLE marketing_briefs (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	brief_type VARCHAR(32) NOT NULL,
	template_slug VARCHAR(80),
	title VARCHAR(160) NOT NULL,
	summary TEXT,
	report_subtitle VARCHAR(240),
	rationale TEXT,
	goal_prompt TEXT NOT NULL,
	target_audience TEXT,
	tone_override VARCHAR(120),
	status VARCHAR(24) NOT NULL,
	source_kind VARCHAR(24),
	source_session_id VARCHAR(64),
	used_strategy_report BOOLEAN NOT NULL,
	context_sources JSON NOT NULL,
	groups JSON,
	content JSON NOT NULL,
	created_by VARCHAR(80),
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_mkt_briefs_type CHECK (brief_type IN ('landing_page','pitch_deck','social_posts','blog_article','youtube_script','campaign_broadcast','custom')),
	CONSTRAINT ck_mkt_briefs_status CHECK (status IN ('draft','ready_for_creative','sent')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(source_session_id) REFERENCES strategy_sessions (id) ON DELETE SET NULL
);
CREATE INDEX ix_mkt_briefs_workspace ON marketing_briefs (workspace_id);
CREATE INDEX ix_mkt_briefs_ws_type ON marketing_briefs (workspace_id, brief_type);
CREATE INDEX ix_mkt_briefs_ws_updated ON marketing_briefs (workspace_id, updated_at);

CREATE TABLE marketing_docs (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	campaign_id VARCHAR(64),
	folder VARCHAR(24) NOT NULL,
	title VARCHAR(160) NOT NULL,
	content TEXT NOT NULL,
	summary VARCHAR(400),
	status VARCHAR(20) NOT NULL,
	foundation_stage_id VARCHAR(60),
	foundation_canvas_item_id VARCHAR(64),
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_mkt_docs_status CHECK (status IN ('draft','active','archived')),
	CONSTRAINT ck_mkt_docs_folder CHECK (folder IN ('positioning','icp','offer','messaging','campaign','content','funnel','other')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(campaign_id) REFERENCES marketing_campaigns (id) ON DELETE SET NULL
);
CREATE INDEX ix_mkt_docs_campaign ON marketing_docs (campaign_id);
CREATE INDEX ix_mkt_docs_workspace ON marketing_docs (workspace_id);

CREATE TABLE social_posts (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	title VARCHAR(160) NOT NULL,
	platform VARCHAR(20) NOT NULL,
	format VARCHAR(20) NOT NULL,
	status VARCHAR(20) NOT NULL,
	scheduled_at VARCHAR(40),
	published_at VARCHAR(40),
	review_note TEXT,
	reviewed_by_name VARCHAR(120),
	reviewed_at VARCHAR(40),
	campaign_id VARCHAR(64),
	template_id VARCHAR(80) NOT NULL,
	custom_template_id VARCHAR(64),
	style_ref_id VARCHAR(64),
	caption TEXT NOT NULL,
	hashtags JSON NOT NULL,
	video_script TEXT,
	slides JSON NOT NULL,
	brand_handle VARCHAR(80),
	aspect_ratio VARCHAR(8) NOT NULL,
	content_pillar VARCHAR(24),
	first_comment TEXT,
	evergreen_enabled BOOLEAN,
	evergreen_interval_days INTEGER,
	evergreen_source_post_id VARCHAR(64),
	evergreen_cycle INTEGER,
	evergreen_next_queued_at VARCHAR(40),
	publish_error TEXT,
	publish_attempts INTEGER,
	last_publish_attempt_at VARCHAR(40),
	external_post_url VARCHAR(500),
	reminder_sent_for VARCHAR(40),
	overdue_alert_sent_for VARCHAR(40),
	metrics JSON,
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_social_posts_platform CHECK (platform IN ('instagram','tiktok','facebook','linkedin')),
	CONSTRAINT ck_social_posts_format CHECK (format IN ('single','carousel','reel_cover','story')),
	CONSTRAINT ck_social_posts_status CHECK (status IN ('idea','draft','needs_review','approved','scheduled','published','failed')),
	CONSTRAINT ck_social_posts_ratio CHECK (aspect_ratio IN ('1:1','4:5','9:16','16:9')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(campaign_id) REFERENCES marketing_campaigns (id) ON DELETE SET NULL,
	FOREIGN KEY(custom_template_id) REFERENCES social_custom_templates (id) ON DELETE SET NULL,
	FOREIGN KEY(style_ref_id) REFERENCES social_style_references (id) ON DELETE SET NULL
);
CREATE INDEX ix_social_posts_status ON social_posts (status);
CREATE INDEX ix_social_posts_workspace ON social_posts (workspace_id);
CREATE INDEX ix_social_posts_ws_schedule ON social_posts (workspace_id, scheduled_at);

CREATE TABLE social_review_links (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	title VARCHAR(120) NOT NULL,
	token_hash VARCHAR(128) NOT NULL,
	token_prefix VARCHAR(16) NOT NULL,
	campaign_id VARCHAR(64),
	start_date VARCHAR(16),
	end_date VARCHAR(16),
	include_ideas BOOLEAN NOT NULL,
	expires_at VARCHAR(40) NOT NULL,
	revoked_at VARCHAR(40),
	created_by VARCHAR(64) NOT NULL,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(campaign_id) REFERENCES marketing_campaigns (id) ON DELETE SET NULL,
	FOREIGN KEY(created_by) REFERENCES users (id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX ix_social_review_links_token_hash ON social_review_links (token_hash);
CREATE INDEX ix_social_review_links_workspace ON social_review_links (workspace_id);

CREATE TABLE test_chat_messages (
	id VARCHAR(120) NOT NULL,
	session_id VARCHAR(120) NOT NULL,
	role VARCHAR(16) NOT NULL,
	content TEXT NOT NULL,
	status VARCHAR(24) NOT NULL,
	model_used VARCHAR(80),
	created_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(session_id) REFERENCES test_chat_sessions (id) ON DELETE CASCADE
);
CREATE INDEX ix_test_chat_messages_session ON test_chat_messages (session_id);

CREATE TABLE approval_queue_items (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	kind VARCHAR(24) NOT NULL,
	status VARCHAR(16) NOT NULL,
	title VARCHAR(200) NOT NULL,
	summary TEXT NOT NULL,
	document_id VARCHAR(64),
	conversation_id VARCHAR(64),
	contact_id VARCHAR(64),
	customer_name VARCHAR(160) NOT NULL,
	customer_phone VARCHAR(40),
	draft_message TEXT NOT NULL,
	requested_by VARCHAR(120) NOT NULL,
	source_route VARCHAR(200),
	reviewed_by VARCHAR(120),
	reviewed_at VARCHAR(40),
	rejection_reason TEXT,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_approval_queue_kind CHECK (kind IN ('quotation_send','invoice_send','letter_send','discount_override')),
	CONSTRAINT ck_approval_queue_status CHECK (status IN ('pending','approved','rejected')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(document_id) REFERENCES business_documents (id) ON DELETE SET NULL
);
CREATE INDEX ix_approval_queue_ws_conv ON approval_queue_items (workspace_id, conversation_id);
CREATE INDEX ix_approval_queue_ws_status ON approval_queue_items (workspace_id, status);

CREATE TABLE crm_calendar_slots (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	kind VARCHAR(24) NOT NULL,
	title VARCHAR(160) NOT NULL,
	recurrence VARCHAR(16) NOT NULL,
	date VARCHAR(16),
	end_date VARCHAR(16),
	all_day BOOLEAN,
	days_of_week JSON,
	until_date VARCHAR(16),
	start_time VARCHAR(8) NOT NULL,
	end_time VARCHAR(8) NOT NULL,
	capacity INTEGER,
	booking_page_id VARCHAR(64),
	catalog_item_id VARCHAR(64),
	price FLOAT,
	currency VARCHAR(12),
	auto_tag VARCHAR(60),
	move_to_stage_id VARCHAR(80),
	host_name VARCHAR(120),
	location_label VARCHAR(200),
	notes TEXT,
	color VARCHAR(24),
	status VARCHAR(16) NOT NULL,
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_crm_slots_kind CHECK (kind IN ('open_slot','class_program','blocked')),
	CONSTRAINT ck_crm_slots_recurrence CHECK (recurrence IN ('single','weekly')),
	CONSTRAINT ck_crm_slots_status CHECK (status IN ('active','paused')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(booking_page_id) REFERENCES crm_booking_pages (id) ON DELETE SET NULL,
	FOREIGN KEY(catalog_item_id) REFERENCES crm_catalog_items (id) ON DELETE SET NULL
);
CREATE INDEX ix_crm_slots_workspace ON crm_calendar_slots (workspace_id);
CREATE INDEX ix_crm_slots_ws_date ON crm_calendar_slots (workspace_id, date);

CREATE TABLE crm_chatbot_sessions (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	chatbot_id VARCHAR(64) NOT NULL,
	session_token VARCHAR(120) NOT NULL,
	visitor_name VARCHAR(160),
	visitor_email VARCHAR(160),
	visitor_phone VARCHAR(32),
	contact_id VARCHAR(64),
	messages JSON NOT NULL,
	visitor_message_count INTEGER NOT NULL,
	last_message_at VARCHAR(40) NOT NULL,
	utm_source VARCHAR(120),
	utm_medium VARCHAR(120),
	utm_campaign VARCHAR(120),
	created_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(chatbot_id) REFERENCES crm_chatbot_widgets (id) ON DELETE CASCADE,
	FOREIGN KEY(contact_id) REFERENCES crm_contacts (id) ON DELETE SET NULL
);
CREATE INDEX ix_crm_chatbot_sess_bot_last ON crm_chatbot_sessions (chatbot_id, last_message_at);
CREATE INDEX ix_crm_chatbot_sess_bot_token ON crm_chatbot_sessions (chatbot_id, session_token);
CREATE INDEX ix_crm_chatbot_sess_ws_last ON crm_chatbot_sessions (workspace_id, last_message_at);

CREATE TABLE crm_conversations (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	contact_id VARCHAR(64) NOT NULL,
	channel_id VARCHAR(64),
	external_jid VARCHAR(160) NOT NULL,
	mode VARCHAR(16) NOT NULL,
	status VARCHAR(24) NOT NULL,
	assigned_to VARCHAR(64),
	assigned_operator_name VARCHAR(120),
	assigned_operator_phone VARCHAR(32),
	unread_count INTEGER NOT NULL,
	last_message_at VARCHAR(40) NOT NULL,
	last_message_preview VARCHAR(400),
	last_inbound_at FLOAT,
	ctwa_free_until FLOAT,
	inbox_visibility VARCHAR(24),
	campaign_capture_reason VARCHAR(240),
	routed_agent_id VARCHAR(64),
	escalation_reason VARCHAR(300),
	handoff_summary TEXT,
	handoff_steps_taken JSON,
	handoff_agent_id VARCHAR(64),
	handoff_manager_user_id VARCHAR(64),
	handoff_requested_at FLOAT,
	handoff_resolved_at FLOAT,
	handoff_resolved_by VARCHAR(64),
	handoff_outcome VARCHAR(24),
	labels JSON,
	ai_review TEXT,
	ai_review_updated_at VARCHAR(40),
	ai_review_scheduled_for FLOAT,
	archived BOOLEAN,
	muted BOOLEAN,
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_crm_conv_mode CHECK (mode IN ('ai','manual')),
	CONSTRAINT ck_crm_conv_status CHECK (status IN ('open','needs_human','closed')),
	CONSTRAINT ck_crm_conv_visibility CHECK (inbox_visibility IS NULL OR inbox_visibility IN ('inbox','campaign_only')),
	CONSTRAINT ck_crm_conv_handoff_outcome CHECK (handoff_outcome IS NULL OR handoff_outcome IN ('claimed','returned_to_ai')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(contact_id) REFERENCES crm_contacts (id) ON DELETE CASCADE,
	FOREIGN KEY(assigned_to) REFERENCES users (id) ON DELETE SET NULL,
	FOREIGN KEY(handoff_manager_user_id) REFERENCES users (id) ON DELETE SET NULL,
	FOREIGN KEY(handoff_resolved_by) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX ix_crm_conv_channel_jid ON crm_conversations (channel_id, external_jid);
CREATE INDEX ix_crm_conv_contact ON crm_conversations (contact_id);
CREATE INDEX ix_crm_conv_ws_last_msg ON crm_conversations (workspace_id, last_message_at);
CREATE INDEX ix_crm_conv_ws_status ON crm_conversations (workspace_id, status);

CREATE TABLE crm_form_sessions (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	form_id VARCHAR(64) NOT NULL,
	form_name VARCHAR(120) NOT NULL,
	form_slug VARCHAR(80) NOT NULL,
	session_token VARCHAR(120) NOT NULL,
	status VARCHAR(20) NOT NULL,
	step_reached INTEGER NOT NULL,
	total_steps INTEGER NOT NULL,
	lead_name VARCHAR(160),
	lead_phone VARCHAR(32),
	lead_email VARCHAR(160),
	partial_values JSON,
	contact_id VARCHAR(64),
	assigned_to VARCHAR(64),
	assigned_operator_name VARCHAR(120),
	assigned_operator_phone VARCHAR(32),
	utm_source VARCHAR(120),
	utm_medium VARCHAR(120),
	utm_campaign VARCHAR(120),
	consent_audit JSON,
	started_at VARCHAR(40) NOT NULL,
	last_active_at VARCHAR(40) NOT NULL,
	submitted_at VARCHAR(40),
	PRIMARY KEY (id),
	CONSTRAINT ck_crm_form_sessions_status CHECK (status IN ('started','abandoned','submitted')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(form_id) REFERENCES crm_lead_forms (id) ON DELETE CASCADE,
	FOREIGN KEY(contact_id) REFERENCES crm_contacts (id) ON DELETE SET NULL,
	FOREIGN KEY(assigned_to) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX ix_crm_form_sessions_form_token ON crm_form_sessions (form_id, session_token);
CREATE INDEX ix_crm_form_sessions_ws_active ON crm_form_sessions (workspace_id, last_active_at);

CREATE TABLE crm_rotator_clicks (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	rotator_id VARCHAR(64) NOT NULL,
	operator_id VARCHAR(64),
	operator_name VARCHAR(120) NOT NULL,
	operator_phone VARCHAR(32) NOT NULL,
	operator_user_id VARCHAR(64),
	utm_source VARCHAR(120),
	utm_medium VARCHAR(120),
	utm_campaign VARCHAR(120),
	matched_contact_id VARCHAR(64),
	created_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(rotator_id) REFERENCES crm_rotator_links (id) ON DELETE CASCADE,
	FOREIGN KEY(operator_user_id) REFERENCES users (id) ON DELETE SET NULL,
	FOREIGN KEY(matched_contact_id) REFERENCES crm_contacts (id) ON DELETE SET NULL
);
CREATE INDEX ix_crm_rotator_clicks_ws_created ON crm_rotator_clicks (workspace_id, created_at);

CREATE TABLE crm_tasks (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	contact_id VARCHAR(64),
	title VARCHAR(200) NOT NULL,
	description TEXT,
	due_at VARCHAR(40),
	completed BOOLEAN NOT NULL,
	completed_at VARCHAR(40),
	assigned_to VARCHAR(64),
	created_by VARCHAR(64) NOT NULL,
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(contact_id) REFERENCES crm_contacts (id) ON DELETE SET NULL,
	FOREIGN KEY(assigned_to) REFERENCES users (id) ON DELETE SET NULL,
	FOREIGN KEY(created_by) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_crm_tasks_contact ON crm_tasks (contact_id);
CREATE INDEX ix_crm_tasks_workspace ON crm_tasks (workspace_id);

CREATE TABLE crm_bookings (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	booking_page_id VARCHAR(64),
	booking_page_name VARCHAR(120),
	calendar_slot_id VARCHAR(64),
	contact_id VARCHAR(64),
	assigned_to VARCHAR(64),
	customer_name VARCHAR(160) NOT NULL,
	customer_phone VARCHAR(32),
	customer_email VARCHAR(160),
	notes TEXT,
	start_at VARCHAR(40) NOT NULL,
	end_at VARCHAR(40) NOT NULL,
	all_day BOOLEAN,
	rescheduled_from VARCHAR(40),
	location_label VARCHAR(200),
	checked_in BOOLEAN,
	checked_in_at VARCHAR(40),
	deal_amount FLOAT,
	currency VARCHAR(12),
	status VARCHAR(20) NOT NULL,
	google_event_id VARCHAR(160),
	google_event_link VARCHAR(500),
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_crm_bookings_status CHECK (status IN ('confirmed','completed','cancelled')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(booking_page_id) REFERENCES crm_booking_pages (id) ON DELETE SET NULL,
	FOREIGN KEY(calendar_slot_id) REFERENCES crm_calendar_slots (id) ON DELETE SET NULL,
	FOREIGN KEY(contact_id) REFERENCES crm_contacts (id) ON DELETE SET NULL,
	FOREIGN KEY(assigned_to) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX ix_crm_bookings_page_start ON crm_bookings (booking_page_id, start_at);
CREATE INDEX ix_crm_bookings_slot_start ON crm_bookings (calendar_slot_id, start_at);
CREATE INDEX ix_crm_bookings_workspace ON crm_bookings (workspace_id);
CREATE INDEX ix_crm_bookings_ws_start ON crm_bookings (workspace_id, start_at);

CREATE TABLE crm_messages (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	conversation_id VARCHAR(64) NOT NULL,
	direction VARCHAR(24) NOT NULL,
	sender_user_id VARCHAR(64),
	sender_agent_id VARCHAR(64),
	sender_name VARCHAR(120),
	content TEXT NOT NULL,
	external_message_id VARCHAR(160),
	delivery_status VARCHAR(24),
	delivery_error TEXT,
	delivered_at VARCHAR(40),
	read_at VARCHAR(40),
	starred BOOLEAN,
	reactions JSON,
	reply_to_message_id VARCHAR(64),
	reply_to_preview VARCHAR(240),
	forwarded_from VARCHAR(160),
	media_storage_id VARCHAR(160),
	media_mime_type VARCHAR(120),
	media_file_name VARCHAR(200),
	media_size_bytes INTEGER,
	media_kind VARCHAR(24),
	transcript_text TEXT,
	transcript_status VARCHAR(24),
	interactive_payload JSON,
	interactive_reply_id VARCHAR(120),
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_crm_msg_direction CHECK (direction IN ('inbound','outbound_ai','outbound_human','whisper')),
	CONSTRAINT ck_crm_msg_delivery_status CHECK (delivery_status IS NULL OR delivery_status IN ('queued','sent','delivered','read','failed')),
	CONSTRAINT ck_crm_msg_media_kind CHECK (media_kind IS NULL OR media_kind IN ('image','pdf','document','audio','video')),
	CONSTRAINT ck_crm_msg_transcript_status CHECK (transcript_status IS NULL OR transcript_status IN ('pending','done','failed')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(conversation_id) REFERENCES crm_conversations (id) ON DELETE CASCADE,
	FOREIGN KEY(sender_user_id) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX ix_crm_msg_conversation ON crm_messages (conversation_id);
CREATE INDEX ix_crm_msg_external_id ON crm_messages (external_message_id);
CREATE INDEX ix_crm_msg_workspace ON crm_messages (workspace_id);

CREATE TABLE crm_stage_suggestions (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	contact_id VARCHAR(64) NOT NULL,
	conversation_id VARCHAR(64),
	from_stage_id VARCHAR(80) NOT NULL,
	to_stage_id VARCHAR(80) NOT NULL,
	confidence FLOAT,
	reason TEXT NOT NULL,
	status VARCHAR(20) NOT NULL,
	resolved_by VARCHAR(64),
	resolved_at VARCHAR(40),
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_crm_stage_sugg_status CHECK (status IN ('pending','approved','dismissed')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(contact_id) REFERENCES crm_contacts (id) ON DELETE CASCADE,
	FOREIGN KEY(conversation_id) REFERENCES crm_conversations (id) ON DELETE SET NULL,
	FOREIGN KEY(resolved_by) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX ix_crm_stage_sugg_contact ON crm_stage_suggestions (contact_id);
CREATE INDEX ix_crm_stage_sugg_ws_status ON crm_stage_suggestions (workspace_id, status);

CREATE TABLE crm_tickets (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	ticket_number VARCHAR(32) NOT NULL,
	contact_id VARCHAR(64) NOT NULL,
	conversation_id VARCHAR(64),
	title VARCHAR(200) NOT NULL,
	description TEXT,
	stage VARCHAR(24) NOT NULL,
	priority VARCHAR(16) NOT NULL,
	category VARCHAR(24) NOT NULL,
	assigned_to VARCHAR(64),
	source VARCHAR(24) NOT NULL,
	created_by_ai BOOLEAN NOT NULL,
	requires_human_review BOOLEAN NOT NULL,
	review_reason VARCHAR(400),
	reviewed_by VARCHAR(64),
	reviewed_at VARCHAR(40),
	resolution_summary TEXT,
	sla_due_at VARCHAR(40) NOT NULL,
	resolved_at VARCHAR(40),
	is_demo BOOLEAN,
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_crm_tickets_stage CHECK (stage IN ('new','ai_investigating','waiting_customer','escalated_human','resolved')),
	CONSTRAINT ck_crm_tickets_priority CHECK (priority IN ('urgent','high','medium','low')),
	CONSTRAINT ck_crm_tickets_category CHECK (category IN ('billing_refund','delivery','technical','complaint','general')),
	CONSTRAINT ck_crm_tickets_source CHECK (source IN ('whatsapp','chatbot','manual','ai_copilot')),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
	FOREIGN KEY(contact_id) REFERENCES crm_contacts (id) ON DELETE CASCADE,
	FOREIGN KEY(conversation_id) REFERENCES crm_conversations (id) ON DELETE SET NULL,
	FOREIGN KEY(assigned_to) REFERENCES users (id) ON DELETE SET NULL,
	FOREIGN KEY(reviewed_by) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX ix_crm_tickets_contact ON crm_tickets (contact_id);
CREATE INDEX ix_crm_tickets_conversation ON crm_tickets (conversation_id);
CREATE INDEX ix_crm_tickets_workspace ON crm_tickets (workspace_id);
CREATE INDEX ix_crm_tickets_ws_stage ON crm_tickets (workspace_id, stage);

CREATE TABLE workspace_records (
	id VARCHAR(64) NOT NULL,
	workspace_id VARCHAR(64) NOT NULL,
	collection VARCHAR(40) NOT NULL,
	parent_id VARCHAR(120),
	data JSON NOT NULL,
	created_by VARCHAR(64),
	created_at VARCHAR(40) NOT NULL,
	updated_at VARCHAR(40) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_workspace_records_parent ON workspace_records (workspace_id, collection, parent_id);

CREATE TABLE workspace_files (
	id VARCHAR(64) NOT NULL, 
	workspace_id VARCHAR(64) NOT NULL, 
	content_type VARCHAR(120) NOT NULL, 
	size_bytes INTEGER NOT NULL, 
	content BYTEA NOT NULL, 
	created_by VARCHAR(64), 
	created_at VARCHAR(40) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
);
CREATE INDEX ix_workspace_files_workspace ON workspace_files (workspace_id);

CREATE TABLE pemakaian_ai (
	id bigint generated always as identity primary key,
	pemilik text not null,
	pada timestamptz not null default now()
);
CREATE INDEX ix_pemakaian_ai_pada ON pemakaian_ai (pada, pemilik);

CREATE TABLE percobaan_publik (
	id bigint generated always as identity primary key,
	aksi text not null,
	pengunjung text not null,
	pada timestamptz not null default now()
);
CREATE INDEX ix_percobaan_publik_cari ON percobaan_publik (aksi, pengunjung, pada);
CREATE INDEX ix_percobaan_publik_pada ON percobaan_publik (pada);

-- Menghapus perusahaan ikut membersihkan workspace dan akun ruangnya. Akun email tidak ikut terhapus.
create function hapus_modul_bisnis() returns trigger language plpgsql as $$
begin
  delete from workspaces where id = old.id::text;
  delete from users u using pengguna p
    where p.perusahaan_id = old.id and u.id = p.id::text
      and not exists (select 1 from auth_accounts a where a.user_id = u.id)
      and not exists (select 1 from workspaces w where w.owner_id = u.id);
  return old;
end $$;
create trigger hapus_modul_bisnis before delete on perusahaan
  for each row execute function hapus_modul_bisnis();
