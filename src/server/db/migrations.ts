import type { DatabaseSync } from 'node:sqlite';

export const CURRENT_SCHEMA_VERSION = 7;

export function getSchemaVersion(db: DatabaseSync): number {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number };
  return row.user_version;
}

function setSchemaVersion(db: DatabaseSync, version: number): void {
  // PRAGMA não aceita parâmetros; o valor é sempre um inteiro controlado pelo código.
  db.exec(`PRAGMA user_version = ${Math.trunc(version)}`);
}

function tableExists(db: DatabaseSync, table: string): boolean {
  const row = db
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(table);
  return Boolean(row);
}

function columnExists(db: DatabaseSync, table: string, column: string): boolean {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as unknown as Array<{
    name: string;
  }>;
  return rows.some((row) => row.name === column);
}

function addColumnIfMissing(
  db: DatabaseSync,
  table: string,
  column: string,
  definition: string,
): void {
  if (!columnExists(db, table, column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

/**
 * Reconstrói a tabela `pdis` para ampliar o CHECK de status (workflow de validação).
 * Segue o procedimento oficial do SQLite para alterar constraints: a desativação de
 * foreign keys precisa ocorrer fora da transação.
 */
function rebuildPdisTableWithWorkflowStatus(db: DatabaseSync): void {
  db.exec('PRAGMA foreign_keys = OFF');
  try {
    db.exec('BEGIN');
    try {
      db.exec(`
        CREATE TABLE pdis_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
          cycle_id INTEGER NOT NULL REFERENCES cycles(id) ON DELETE RESTRICT,
          title TEXT NOT NULL,
          career_goal TEXT NOT NULL,
          strengths TEXT NOT NULL DEFAULT '',
          improvement_areas TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL CHECK (status IN ('draft', 'submitted', 'returned', 'active', 'completed', 'paused')),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        INSERT INTO pdis_new (id, employee_id, cycle_id, title, career_goal, strengths, improvement_areas, status, created_at, updated_at)
          SELECT id, employee_id, cycle_id, title, career_goal, strengths, improvement_areas, status, created_at, updated_at FROM pdis;
        DROP TABLE pdis;
        ALTER TABLE pdis_new RENAME TO pdis;
        CREATE INDEX IF NOT EXISTS idx_pdis_employee_id ON pdis(employee_id);
        CREATE INDEX IF NOT EXISTS idx_pdis_cycle_id ON pdis(cycle_id);
      `);
      const violations = db.prepare('PRAGMA foreign_key_check').all();
      if (violations.length > 0) {
        throw new Error(
          `Migração v2 abortada: ${violations.length} violação(ões) de chave estrangeira após reconstruir "pdis".`,
        );
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
}

function createV2Tables(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS career_tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      department TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS job_positions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      department TEXT NOT NULL,
      track_id INTEGER REFERENCES career_tracks(id) ON DELETE SET NULL,
      level_order INTEGER NOT NULL DEFAULT 1,
      is_critical INTEGER NOT NULL DEFAULT 0,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS competencies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL CHECK (category IN ('technical', 'behavioral', 'leadership', 'business')),
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS position_competencies (
      position_id INTEGER NOT NULL REFERENCES job_positions(id) ON DELETE CASCADE,
      competency_id INTEGER NOT NULL REFERENCES competencies(id) ON DELETE CASCADE,
      expected_level INTEGER NOT NULL CHECK (expected_level BETWEEN 1 AND 5),
      PRIMARY KEY (position_id, competency_id)
    );

    CREATE TABLE IF NOT EXISTS employee_competency_assessments (
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      competency_id INTEGER NOT NULL REFERENCES competencies(id) ON DELETE CASCADE,
      self_level INTEGER CHECK (self_level BETWEEN 1 AND 5),
      manager_level INTEGER CHECK (manager_level BETWEEN 1 AND 5),
      self_assessed_at TEXT,
      manager_assessed_at TEXT,
      PRIMARY KEY (employee_id, competency_id)
    );

    CREATE TABLE IF NOT EXISTS performance_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      cycle_id INTEGER NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
      performance INTEGER NOT NULL CHECK (performance BETWEEN 1 AND 3),
      potential INTEGER NOT NULL CHECK (potential BETWEEN 1 AND 3),
      reviewer_name TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (employee_id, cycle_id)
    );

    CREATE TABLE IF NOT EXISTS succession_candidates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      position_id INTEGER NOT NULL REFERENCES job_positions(id) ON DELETE CASCADE,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      readiness TEXT NOT NULL CHECK (readiness IN ('ready_now', 'ready_1_2_years', 'ready_3_plus')),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      UNIQUE (position_id, employee_id)
    );

    CREATE TABLE IF NOT EXISTS trainings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      provider TEXT NOT NULL,
      modality TEXT NOT NULL CHECK (modality IN ('online', 'in_person', 'hybrid')),
      origin TEXT NOT NULL CHECK (origin IN ('internal', 'external')),
      workload_hours INTEGER NOT NULL DEFAULT 0,
      cost REAL NOT NULL DEFAULT 0,
      url TEXT NOT NULL DEFAULT '',
      competency_id INTEGER REFERENCES competencies(id) ON DELETE SET NULL,
      description TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS department_budgets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      department TEXT NOT NULL,
      cycle_id INTEGER NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
      amount REAL NOT NULL CHECK (amount >= 0),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (department, cycle_id)
    );

    CREATE TABLE IF NOT EXISTS action_evidences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action_id INTEGER NOT NULL REFERENCES pdi_actions(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK (kind IN ('file', 'link')),
      title TEXT NOT NULL,
      url TEXT NOT NULL DEFAULT '',
      original_file_name TEXT NOT NULL DEFAULT '',
      stored_file_name TEXT NOT NULL DEFAULT '',
      mime_type TEXT NOT NULL DEFAULT '',
      size_bytes INTEGER NOT NULL DEFAULT 0,
      uploaded_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pdi_workflow_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pdi_id INTEGER NOT NULL REFERENCES pdis(id) ON DELETE CASCADE,
      action TEXT NOT NULL CHECK (action IN ('created', 'submitted', 'approved', 'returned', 'reopened')),
      from_status TEXT NOT NULL,
      to_status TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL CHECK (actor_role IN ('employee', 'manager', 'hr')),
      comment TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_role TEXT NOT NULL CHECK (recipient_role IN ('employee', 'manager', 'hr')),
      recipient_name TEXT NOT NULL,
      recipient_employee_id INTEGER REFERENCES employees(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      link TEXT NOT NULL DEFAULT '',
      dedupe_key TEXT NOT NULL UNIQUE,
      read_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS email_outbox (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notification_id INTEGER REFERENCES notifications(id) ON DELETE SET NULL,
      to_name TEXT NOT NULL,
      to_address TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pdi_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      position_id INTEGER REFERENCES job_positions(id) ON DELETE SET NULL,
      career_goal_suggestion TEXT NOT NULL DEFAULT '',
      content_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_evidences_action_id ON action_evidences(action_id);
    CREATE INDEX IF NOT EXISTS idx_workflow_pdi_id ON pdi_workflow_events(pdi_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications(recipient_role, recipient_name);
  `);

  addColumnIfMissing(db, 'employees', 'position_id', 'INTEGER REFERENCES job_positions(id) ON DELETE SET NULL');
  addColumnIfMissing(db, 'employees', 'is_mentor', 'INTEGER NOT NULL DEFAULT 0');
  addColumnIfMissing(db, 'employees', 'mentor_expertise', "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, 'pdi_objectives', 'competency_id', 'INTEGER REFERENCES competencies(id) ON DELETE SET NULL');
  addColumnIfMissing(db, 'pdi_actions', 'training_id', 'INTEGER REFERENCES trainings(id) ON DELETE SET NULL');
  addColumnIfMissing(db, 'pdi_actions', 'mentor_employee_id', 'INTEGER REFERENCES employees(id) ON DELETE SET NULL');
  addColumnIfMissing(db, 'pdi_actions', 'estimated_cost', 'REAL NOT NULL DEFAULT 0');
}

function migrateToV3(db: DatabaseSync): void {
  addColumnIfMissing(
    db,
    'performance_reviews',
    'calibration_status',
    "TEXT NOT NULL DEFAULT 'draft'",
  );
  addColumnIfMissing(
    db,
    'performance_reviews',
    'initial_performance',
    'INTEGER',
  );
  addColumnIfMissing(
    db,
    'performance_reviews',
    'initial_potential',
    'INTEGER',
  );
  addColumnIfMissing(
    db,
    'performance_reviews',
    'calibrated_by',
    "TEXT NOT NULL DEFAULT ''",
  );
  addColumnIfMissing(db, 'performance_reviews', 'calibrated_at', 'TEXT');
  addColumnIfMissing(db, 'performance_reviews', 'released_at', 'TEXT');
  addColumnIfMissing(
    db,
    'performance_reviews',
    'calibration_justification',
    "TEXT NOT NULL DEFAULT ''",
  );

  db.exec(`
    UPDATE performance_reviews
    SET
      initial_performance = COALESCE(initial_performance, performance),
      initial_potential = COALESCE(initial_potential, potential)
    WHERE initial_performance IS NULL OR initial_potential IS NULL;

    CREATE TABLE IF NOT EXISTS performance_calibration_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      review_id INTEGER NOT NULL REFERENCES performance_reviews(id) ON DELETE CASCADE,
      action TEXT NOT NULL CHECK (action IN ('submitted_for_calibration', 'calibrated', 'released', 'reopened')),
      from_status TEXT NOT NULL,
      to_status TEXT NOT NULL,
      previous_performance INTEGER NOT NULL CHECK (previous_performance BETWEEN 1 AND 3),
      previous_potential INTEGER NOT NULL CHECK (previous_potential BETWEEN 1 AND 3),
      new_performance INTEGER NOT NULL CHECK (new_performance BETWEEN 1 AND 3),
      new_potential INTEGER NOT NULL CHECK (new_potential BETWEEN 1 AND 3),
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL CHECK (actor_role IN ('employee', 'manager', 'hr')),
      justification TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_calibration_events_review_id
      ON performance_calibration_events(review_id);

    CREATE TABLE IF NOT EXISTS employee_retention_risks (
      employee_id INTEGER PRIMARY KEY REFERENCES employees(id) ON DELETE CASCADE,
      flight_risk TEXT NOT NULL CHECK (flight_risk IN ('low', 'medium', 'high')),
      impact_of_loss TEXT NOT NULL CHECK (impact_of_loss IN ('low', 'medium', 'high')),
      risk_factors TEXT NOT NULL DEFAULT '',
      mitigation_plan TEXT NOT NULL DEFAULT '',
      assessed_by TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  addColumnIfMissing(
    db,
    'succession_candidates',
    'development_pdi_id',
    'INTEGER REFERENCES pdis(id) ON DELETE SET NULL',
  );
}

function migrateToV4(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS employee_competency_history (
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      competency_id INTEGER NOT NULL REFERENCES competencies(id) ON DELETE CASCADE,
      cycle_id INTEGER NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
      self_level INTEGER CHECK (self_level BETWEEN 1 AND 5),
      manager_level INTEGER CHECK (manager_level BETWEEN 1 AND 5),
      recorded_at TEXT NOT NULL,
      PRIMARY KEY (employee_id, competency_id, cycle_id)
    );

    CREATE TABLE IF NOT EXISTS strategic_okrs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cycle_id INTEGER NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
      department TEXT NOT NULL,
      title TEXT NOT NULL,
      key_results TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
      status TEXT NOT NULL DEFAULT 'on_track' CHECK (status IN ('on_track', 'at_risk', 'completed')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS continuous_feedbacks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      author_name TEXT NOT NULL,
      author_role TEXT NOT NULL CHECK (author_role IN ('employee', 'manager', 'hr')),
      kind TEXT NOT NULL CHECK (kind IN ('recognition', 'constructive')),
      competency_id INTEGER REFERENCES competencies(id) ON DELETE SET NULL,
      situation TEXT NOT NULL,
      behavior TEXT NOT NULL,
      impact TEXT NOT NULL,
      converted_objective_id INTEGER REFERENCES pdi_objectives(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS training_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      cycle_id INTEGER NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
      training_id INTEGER REFERENCES trainings(id) ON DELETE SET NULL,
      pdi_action_id INTEGER REFERENCES pdi_actions(id) ON DELETE SET NULL,
      custom_title TEXT NOT NULL DEFAULT '',
      provider TEXT NOT NULL DEFAULT '',
      estimated_cost REAL NOT NULL DEFAULT 0 CHECK (estimated_cost >= 0),
      justification TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending_manager', 'pending_hr', 'approved', 'rejected')),
      manager_decision_by TEXT NOT NULL DEFAULT '',
      manager_decision_at TEXT,
      hr_decision_by TEXT NOT NULL DEFAULT '',
      hr_decision_at TEXT,
      decision_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS training_evaluations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      training_id INTEGER NOT NULL REFERENCES trainings(id) ON DELETE CASCADE,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      pdi_action_id INTEGER REFERENCES pdi_actions(id) ON DELETE SET NULL,
      reaction_score INTEGER NOT NULL CHECK (reaction_score BETWEEN 1 AND 5),
      nps_score INTEGER NOT NULL CHECK (nps_score BETWEEN 0 AND 10),
      would_recommend INTEGER NOT NULL DEFAULT 1,
      reaction_notes TEXT NOT NULL DEFAULT '',
      application_score INTEGER CHECK (application_score BETWEEN 1 AND 5),
      application_notes TEXT NOT NULL DEFAULT '',
      application_evaluated_by TEXT NOT NULL DEFAULT '',
      application_evaluated_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_feedback_employee_id ON continuous_feedbacks(employee_id);
    CREATE INDEX IF NOT EXISTS idx_okrs_cycle_id ON strategic_okrs(cycle_id);
    CREATE INDEX IF NOT EXISTS idx_training_req_cycle_id ON training_requests(cycle_id);
    CREATE INDEX IF NOT EXISTS idx_training_eval_training_id ON training_evaluations(training_id);
  `);

  addColumnIfMissing(
    db,
    'pdis',
    'plan_type',
    "TEXT NOT NULL DEFAULT 'career_pdi'",
  );
  addColumnIfMissing(
    db,
    'pdis',
    'carried_from_pdi_id',
    'INTEGER REFERENCES pdis(id) ON DELETE SET NULL',
  );
  addColumnIfMissing(db, 'pdis', 'employee_acknowledged_at', 'TEXT');
  addColumnIfMissing(
    db,
    'pdis',
    'employee_acknowledged_by',
    "TEXT NOT NULL DEFAULT ''",
  );
  addColumnIfMissing(db, 'pdis', 'manager_acknowledged_at', 'TEXT');
  addColumnIfMissing(
    db,
    'pdis',
    'manager_acknowledged_by',
    "TEXT NOT NULL DEFAULT ''",
  );
  addColumnIfMissing(
    db,
    'pdi_objectives',
    'okr_id',
    'INTEGER REFERENCES strategic_okrs(id) ON DELETE SET NULL',
  );
}

function migrateToV5(db: DatabaseSync): void {
  addColumnIfMissing(
    db,
    'employees',
    'max_mentees',
    'INTEGER NOT NULL DEFAULT 3',
  );

  db.exec(`
    CREATE TABLE IF NOT EXISTS mentorship_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mentor_employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      mentee_employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      competency_id INTEGER REFERENCES competencies(id) ON DELETE SET NULL,
      goal TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'declined', 'completed')),
      decision_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mentorship_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id INTEGER NOT NULL REFERENCES mentorship_requests(id) ON DELETE CASCADE,
      session_date TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 45 CHECK (duration_minutes BETWEEN 15 AND 240),
      topics TEXT NOT NULL,
      action_items TEXT NOT NULL DEFAULT '',
      recorded_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS compliance_requirements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL CHECK (category IN ('regulatory', 'security', 'ethics', 'technical')),
      department TEXT NOT NULL DEFAULT 'Todos',
      validity_months INTEGER NOT NULL DEFAULT 12 CHECK (validity_months >= 0),
      mandatory INTEGER NOT NULL DEFAULT 1,
      description TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS employee_certifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      requirement_id INTEGER NOT NULL REFERENCES compliance_requirements(id) ON DELETE CASCADE,
      completed_at TEXT NOT NULL,
      expires_at TEXT,
      credential_code TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      recorded_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (employee_id, requirement_id)
    );

    CREATE TABLE IF NOT EXISTS global_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      action TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL CHECK (actor_role IN ('employee', 'manager', 'hr')),
      summary TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_mentorship_req_mentor ON mentorship_requests(mentor_employee_id);
    CREATE INDEX IF NOT EXISTS idx_mentorship_sess_req ON mentorship_sessions(request_id);
    CREATE INDEX IF NOT EXISTS idx_emp_cert_expires ON employee_certifications(expires_at);
    CREATE INDEX IF NOT EXISTS idx_audit_entity_created ON global_audit_logs(entity_type, created_at);
  `);
}

function migrateToV6(db: DatabaseSync): void {
  const hasContinuousFeedbacks = tableExists(db, 'continuous_feedbacks');
  const hasPdiObjectives = tableExists(db, 'pdi_objectives');

  db.exec(`
    CREATE TABLE IF NOT EXISTS feedback_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requester_employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      responder_name TEXT NOT NULL,
      responder_role TEXT NOT NULL CHECK (responder_role IN ('employee', 'manager', 'hr')),
      cycle_id INTEGER REFERENCES cycles(id) ON DELETE SET NULL,
      competency_id INTEGER REFERENCES competencies(id) ON DELETE SET NULL,
      context TEXT NOT NULL,
      questions TEXT NOT NULL DEFAULT '',
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'fulfilled', 'declined')),
      fulfilled_feedback_id INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  db.exec('PRAGMA foreign_keys = OFF');
  try {
    db.exec('BEGIN');
    try {
      const targetTableName = hasContinuousFeedbacks
        ? 'continuous_feedbacks_v6'
        : 'continuous_feedbacks';

      db.exec(`
        CREATE TABLE IF NOT EXISTS ${targetTableName} (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
          author_name TEXT NOT NULL,
          author_role TEXT NOT NULL CHECK (author_role IN ('employee', 'manager', 'hr')),
          kind TEXT NOT NULL CHECK (kind IN ('recognition', 'constructive', 'feedforward', 'coaching')),
          framework TEXT NOT NULL DEFAULT 'sbi' CHECK (framework IN ('sbi', 'feedforward', 'start_stop_continue', 'cnv')),
          visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('shared', 'draft', 'private_manager_hr')),
          direction TEXT NOT NULL DEFAULT 'manager_to_employee' CHECK (direction IN ('manager_to_employee', 'employee_to_manager', 'hr_to_employee', 'self_reflection')),
          severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high')),
          competency_id INTEGER REFERENCES competencies(id) ON DELETE SET NULL,
          cycle_id INTEGER REFERENCES cycles(id) ON DELETE SET NULL,
          request_id INTEGER REFERENCES feedback_requests(id) ON DELETE SET NULL,
          situation TEXT NOT NULL,
          behavior TEXT NOT NULL,
          impact TEXT NOT NULL,
          feedforward TEXT NOT NULL DEFAULT '',
          values_tags TEXT NOT NULL DEFAULT '[]',
          acknowledged_at TEXT,
          acknowledged_by TEXT NOT NULL DEFAULT '',
          employee_response TEXT NOT NULL DEFAULT '',
          employee_responded_at TEXT,
          helpful_rating INTEGER CHECK (helpful_rating IS NULL OR (helpful_rating BETWEEN 1 AND 5)),
          converted_objective_id INTEGER REFERENCES pdi_objectives(id) ON DELETE SET NULL,
          converted_pdi_id INTEGER REFERENCES pdis(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);

      if (hasContinuousFeedbacks) {
        const pdiIdLookupExpr = hasPdiObjectives
          ? '(SELECT pdi_id FROM pdi_objectives WHERE id = f.converted_objective_id)'
          : 'NULL';

        db.exec(`
          INSERT INTO continuous_feedbacks_v6 (
            id, employee_id, author_name, author_role, kind,
            framework, visibility, direction, severity,
            competency_id, cycle_id, request_id,
            situation, behavior, impact, feedforward, values_tags,
            acknowledged_at, acknowledged_by, employee_response, employee_responded_at, helpful_rating,
            converted_objective_id, converted_pdi_id, created_at, updated_at
          )
          SELECT
            f.id,
            f.employee_id,
            f.author_name,
            f.author_role,
            f.kind,
            'sbi',
            'shared',
            CASE f.author_role
              WHEN 'manager' THEN 'manager_to_employee'
              WHEN 'hr' THEN 'hr_to_employee'
              ELSE 'employee_to_manager'
            END,
            'medium',
            f.competency_id,
            NULL,
            NULL,
            f.situation,
            f.behavior,
            f.impact,
            '',
            '[]',
            NULL,
            '',
            '',
            NULL,
            NULL,
            f.converted_objective_id,
            ${pdiIdLookupExpr},
            f.created_at,
            f.created_at
          FROM continuous_feedbacks f;

          DROP TABLE continuous_feedbacks;
          ALTER TABLE continuous_feedbacks_v6 RENAME TO continuous_feedbacks;
        `);
      }

      db.exec(`
        CREATE TABLE IF NOT EXISTS feedback_pdi_links (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          feedback_id INTEGER NOT NULL REFERENCES continuous_feedbacks(id) ON DELETE CASCADE,
          pdi_id INTEGER NOT NULL REFERENCES pdis(id) ON DELETE CASCADE,
          objective_id INTEGER REFERENCES pdi_objectives(id) ON DELETE SET NULL,
          link_type TEXT NOT NULL CHECK (link_type IN ('origin_pdi', 'objective')),
          created_at TEXT NOT NULL
        );

        INSERT INTO feedback_pdi_links (feedback_id, pdi_id, objective_id, link_type, created_at)
        SELECT f.id, f.converted_pdi_id, f.converted_objective_id, 'objective', f.created_at
        FROM continuous_feedbacks f
        WHERE f.converted_objective_id IS NOT NULL AND f.converted_pdi_id IS NOT NULL;

        CREATE INDEX IF NOT EXISTS idx_feedback_employee_id ON continuous_feedbacks(employee_id);
        CREATE INDEX IF NOT EXISTS idx_feedback_cycle_id ON continuous_feedbacks(cycle_id);
        CREATE INDEX IF NOT EXISTS idx_feedback_visibility ON continuous_feedbacks(visibility);
        CREATE INDEX IF NOT EXISTS idx_feedback_requests_requester ON feedback_requests(requester_employee_id);
        CREATE INDEX IF NOT EXISTS idx_feedback_requests_status ON feedback_requests(status);
        CREATE INDEX IF NOT EXISTS idx_feedback_pdi_links_pdi ON feedback_pdi_links(pdi_id);
        CREATE INDEX IF NOT EXISTS idx_feedback_pdi_links_feedback ON feedback_pdi_links(feedback_id);
      `);

      const violations = db.prepare('PRAGMA foreign_key_check').all();
      if (violations.length > 0) {
        throw new Error(
          `Migração v6 abortada: ${violations.length} violação(ões) de chave estrangeira após reconstruir "continuous_feedbacks".`,
        );
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
}

function migrateToV7(db: DatabaseSync): void {
  if (tableExists(db, 'pdis')) {
    addColumnIfMissing(
      db,
      'pdis',
      'created_by_role',
      "TEXT NOT NULL DEFAULT 'employee'",
    );
    addColumnIfMissing(db, 'pdis', 'career_aspirations', "TEXT NOT NULL DEFAULT ''");
    addColumnIfMissing(db, 'pdis', 'motivators', "TEXT NOT NULL DEFAULT ''");
    addColumnIfMissing(db, 'pdis', 'energy_drainers', "TEXT NOT NULL DEFAULT ''");
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS development_backlog_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      source_type TEXT NOT NULL CHECK (source_type IN ('feedback_180', 'competency_gap', 'self_reflection')),
      feedback_id INTEGER REFERENCES continuous_feedbacks(id) ON DELETE SET NULL,
      competency_id INTEGER REFERENCES competencies(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'converted_to_pdi', 'archived')),
      converted_pdi_id INTEGER REFERENCES pdis(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pdi_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pdi_id INTEGER NOT NULL REFERENCES pdis(id) ON DELETE CASCADE,
      objective_id INTEGER REFERENCES pdi_objectives(id) ON DELETE CASCADE,
      action_id INTEGER REFERENCES pdi_actions(id) ON DELETE CASCADE,
      parent_comment_id INTEGER REFERENCES pdi_comments(id) ON DELETE CASCADE,
      author_name TEXT NOT NULL,
      author_role TEXT NOT NULL CHECK (author_role IN ('employee', 'manager', 'hr')),
      comment_type TEXT NOT NULL DEFAULT 'comment' CHECK (comment_type IN ('comment', 'suggestion')),
      content TEXT NOT NULL,
      suggested_text TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'accepted', 'declined', 'resolved')),
      decided_by TEXT NOT NULL DEFAULT '',
      decided_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pdi_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pdi_id INTEGER NOT NULL REFERENCES pdis(id) ON DELETE CASCADE,
      version_number INTEGER NOT NULL,
      trigger_event TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL CHECK (actor_role IN ('employee', 'manager', 'hr')),
      snapshot_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (pdi_id, version_number)
    );

    CREATE TABLE IF NOT EXISTS pdi_support_commitments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pdi_id INTEGER NOT NULL REFERENCES pdis(id) ON DELETE CASCADE,
      category TEXT NOT NULL CHECK (category IN ('time', 'budget', 'exposure', 'mentoring', 'tools', 'other')),
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'agreed', 'in_progress', 'fulfilled', 'declined')),
      owner_name TEXT NOT NULL DEFAULT '',
      manager_notes TEXT NOT NULL DEFAULT '',
      due_date TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pdi_change_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pdi_id INTEGER NOT NULL REFERENCES pdis(id) ON DELETE CASCADE,
      requested_by_employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      requested_by_name TEXT NOT NULL,
      reason TEXT NOT NULL,
      proposed_changes TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined')),
      decision_by_name TEXT NOT NULL DEFAULT '',
      decision_notes TEXT NOT NULL DEFAULT '',
      decided_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reflection_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      cycle_id INTEGER REFERENCES cycles(id) ON DELETE SET NULL,
      pdi_action_id INTEGER REFERENCES pdi_actions(id) ON DELETE SET NULL,
      entry_type TEXT NOT NULL DEFAULT 'learning_reflection' CHECK (entry_type IN ('learning_reflection', 'brag_achievement')),
      title TEXT NOT NULL,
      what_learned TEXT NOT NULL,
      how_applied TEXT NOT NULL DEFAULT '',
      impact_summary TEXT NOT NULL DEFAULT '',
      tags_json TEXT NOT NULL DEFAULT '[]',
      entry_date TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pulse_checkins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      pdi_id INTEGER REFERENCES pdis(id) ON DELETE SET NULL,
      week_start TEXT NOT NULL,
      mood_score INTEGER NOT NULL CHECK (mood_score BETWEEN 1 AND 5),
      confidence_score INTEGER NOT NULL CHECK (confidence_score BETWEEN 1 AND 5),
      progress_note TEXT NOT NULL,
      blockers TEXT NOT NULL DEFAULT '',
      help_needed TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS one_on_one_meetings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      manager_name TEXT NOT NULL,
      pdi_id INTEGER REFERENCES pdis(id) ON DELETE SET NULL,
      scheduled_at TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 45,
      status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled')),
      summary_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS one_on_one_agenda_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      meeting_id INTEGER NOT NULL REFERENCES one_on_one_meetings(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      proposed_by_role TEXT NOT NULL DEFAULT 'employee' CHECK (proposed_by_role IN ('employee', 'manager', 'hr')),
      proposed_by_name TEXT NOT NULL,
      recurring INTEGER NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0,
      converted_action_id INTEGER REFERENCES pdi_actions(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS internal_opportunities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('project', 'shadowing', 'job_rotation', 'gig', 'task_force')),
      department TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      competency_ids_json TEXT NOT NULL DEFAULT '[]',
      hours_per_week INTEGER NOT NULL DEFAULT 4,
      duration_weeks INTEGER NOT NULL DEFAULT 8,
      max_participants INTEGER NOT NULL DEFAULT 2,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'closed')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS opportunity_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      opportunity_id INTEGER NOT NULL REFERENCES internal_opportunities(id) ON DELETE CASCADE,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      motivation TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'applied' CHECK (status IN ('applied', 'accepted', 'declined', 'completed')),
      decision_notes TEXT NOT NULL DEFAULT '',
      added_action_id INTEGER REFERENCES pdi_actions(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (opportunity_id, employee_id)
    );

    CREATE TABLE IF NOT EXISTS kudos_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_name TEXT NOT NULL,
      from_role TEXT NOT NULL CHECK (from_role IN ('employee', 'manager', 'hr')),
      to_employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      cultural_value TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS kudos_reactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES kudos_posts(id) ON DELETE CASCADE,
      reaction TEXT NOT NULL CHECK (reaction IN ('applause', 'star', 'heart', 'rocket')),
      actor_name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (post_id, reaction, actor_name)
    );

    CREATE TABLE IF NOT EXISTS ai_interactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      feature TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL CHECK (actor_role IN ('employee', 'manager', 'hr')),
      provider TEXT NOT NULL,
      pii_redactions_count INTEGER NOT NULL DEFAULT 0,
      prompt_preview TEXT NOT NULL,
      response_preview TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS integration_configs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      provider TEXT NOT NULL UNIQUE CHECK (provider IN ('slack', 'teams', 'lms_sync', 'smtp_email')),
      enabled INTEGER NOT NULL DEFAULT 0,
      mode TEXT NOT NULL DEFAULT 'simulated' CHECK (mode IN ('simulated', 'live')),
      webhook_url TEXT NOT NULL DEFAULT '',
      config_json TEXT NOT NULL DEFAULT '{}',
      last_tested_at TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS integration_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      provider TEXT NOT NULL CHECK (provider IN ('slack', 'teams', 'lms_sync', 'smtp_email')),
      event_type TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('delivered', 'simulated', 'failed')),
      payload_preview TEXT NOT NULL,
      response_summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_backlog_employee ON development_backlog_items(employee_id, status);
    CREATE INDEX IF NOT EXISTS idx_pdi_comments_pdi ON pdi_comments(pdi_id);
    CREATE INDEX IF NOT EXISTS idx_pdi_versions_pdi ON pdi_versions(pdi_id, version_number);
    CREATE INDEX IF NOT EXISTS idx_support_commitments_pdi ON pdi_support_commitments(pdi_id);
    CREATE INDEX IF NOT EXISTS idx_change_requests_pdi ON pdi_change_requests(pdi_id, status);
    CREATE INDEX IF NOT EXISTS idx_reflections_employee ON reflection_entries(employee_id, entry_date);
    CREATE INDEX IF NOT EXISTS idx_pulses_employee ON pulse_checkins(employee_id, week_start);
    CREATE INDEX IF NOT EXISTS idx_one_on_one_employee ON one_on_one_meetings(employee_id, scheduled_at);
    CREATE INDEX IF NOT EXISTS idx_agenda_items_meeting ON one_on_one_agenda_items(meeting_id);
    CREATE INDEX IF NOT EXISTS idx_kudos_to_emp ON kudos_posts(to_employee_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_integration_events_provider ON integration_events(provider, created_at);
  `);
}

/**
 * Aplica as migrações pendentes em ordem. Bancos criados antes do versionamento
 * possuem `user_version = 0` e são tratados como v1.
 */
export function runMigrations(db: DatabaseSync): void {
  const version = getSchemaVersion(db);
  if (version < 2) {
    rebuildPdisTableWithWorkflowStatus(db);
    createV2Tables(db);
    setSchemaVersion(db, 2);
  }
  if (version < 3) {
    migrateToV3(db);
    setSchemaVersion(db, 3);
  }
  if (version < 4) {
    migrateToV4(db);
    setSchemaVersion(db, 4);
  }
  if (version < 5) {
    migrateToV5(db);
    setSchemaVersion(db, 5);
  }
  if (version < 6) {
    migrateToV6(db);
    setSchemaVersion(db, 6);
  }
  if (version < 7) {
    migrateToV7(db);
    setSchemaVersion(db, 7);
  }
}
