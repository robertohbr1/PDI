import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { backupBeforeMigration } from '../src/server/db/backup.js';
import { CURRENT_SCHEMA_VERSION, getSchemaVersion } from '../src/server/db/migrations.js';
import { initializeDatabase } from '../src/server/db/schema.js';

describe('Migração SQLite v1 -> v2', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    tempDirs.length = 0;
  });

  it('cria backup e migra banco v1 preservando registros existentes', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdi-migration-'));
    tempDirs.push(tmpDir);
    const dbPath = path.join(tmpDir, 'pdi.sqlite');

    // Simula banco v1 com user_version = 0
    const v1Db = new DatabaseSync(dbPath);
    v1Db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE employees (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL,
        department TEXT NOT NULL,
        manager_name TEXT NOT NULL,
        hire_date TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE cycles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('planned', 'active', 'closed')),
        description TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE pdis (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
        cycle_id INTEGER NOT NULL REFERENCES cycles(id) ON DELETE RESTRICT,
        title TEXT NOT NULL,
        career_goal TEXT NOT NULL,
        strengths TEXT NOT NULL DEFAULT '',
        improvement_areas TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL CHECK (status IN ('draft', 'active', 'completed', 'paused')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE pdi_objectives (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        pdi_id INTEGER NOT NULL REFERENCES pdis(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        competency TEXT NOT NULL,
        category TEXT NOT NULL CHECK (category IN ('technical', 'behavioral', 'leadership', 'business')),
        success_indicator TEXT NOT NULL,
        priority TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE pdi_actions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        objective_id INTEGER NOT NULL REFERENCES pdi_objectives(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        model_70_20_10 TEXT NOT NULL CHECK (model_70_20_10 IN ('70_experience', '20_social', '10_formal')),
        due_date TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('not_started', 'in_progress', 'completed', 'blocked')),
        progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
        evidence_notes TEXT NOT NULL DEFAULT '',
        completed_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE pdi_checkins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        pdi_id INTEGER NOT NULL REFERENCES pdis(id) ON DELETE CASCADE,
        checkin_date TEXT NOT NULL,
        author_name TEXT NOT NULL,
        author_role TEXT NOT NULL CHECK (author_role IN ('manager', 'hr', 'employee')),
        summary TEXT NOT NULL,
        achievements TEXT NOT NULL DEFAULT '',
        blockers TEXT NOT NULL DEFAULT '',
        next_steps TEXT NOT NULL DEFAULT '',
        sentiment TEXT NOT NULL CHECK (sentiment IN ('on_track', 'attention', 'at_risk')),
        created_at TEXT NOT NULL
      );
      INSERT INTO employees (name, email, role, department, manager_name, hire_date, active, created_at, updated_at)
        VALUES ('João Silva', 'joao@empresa.com.br', 'Analista', 'Produto', 'Maria', '2024-01-01', 1, '2026-01-01', '2026-01-01');
      INSERT INTO cycles (name, start_date, end_date, status, description, created_at, updated_at)
        VALUES ('Ciclo 2026', '2026-01-01', '2026-12-31', 'active', '', '2026-01-01', '2026-01-01');
      INSERT INTO pdis (employee_id, cycle_id, title, career_goal, status, created_at, updated_at)
        VALUES (1, 1, 'PDI Legado', 'Crescer em produto', 'active', '2026-01-01', '2026-01-01');
    `);
    v1Db.close();

    const backupPath = backupBeforeMigration(dbPath);
    expect(backupPath).not.toBeNull();
    expect(fs.existsSync(backupPath!)).toBe(true);

    const db = new DatabaseSync(dbPath);
    try {
      db.exec('PRAGMA foreign_keys = ON;');
      initializeDatabase(db);

      expect(getSchemaVersion(db)).toBe(CURRENT_SCHEMA_VERSION);

      const legacyPdi = db
        .prepare('SELECT title, status FROM pdis WHERE id = 1')
        .get() as { title: string; status: string };
      expect(legacyPdi).toEqual({ title: 'PDI Legado', status: 'active' });

      // Novo status 'submitted' deve ser aceito após reconstrução do CHECK
      db.prepare(`
        INSERT INTO pdis (employee_id, cycle_id, title, career_goal, status, created_at, updated_at)
        VALUES (1, 1, 'PDI Novo Workflow', 'Meta', 'submitted', '2026-02-01', '2026-02-01')
      `).run();

      const countRow = db
        .prepare('SELECT COUNT(*) AS count FROM pdis')
        .get() as { count: number };
      expect(countRow.count).toBe(2);

      // Segunda execução de backup não deve duplicar pois já está na última versão
      expect(backupBeforeMigration(dbPath)).toBeNull();
    } finally {
      db.close();
    }
  });

  it('migra banco v2 preservando avaliações 9-Box e sucessores para o schema v3', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdi-migration-v2-'));
    tempDirs.push(tmpDir);
    const dbPath = path.join(tmpDir, 'pdi.sqlite');

    // Primeiro inicializa e popula um banco completo e força user_version = 2 removendo colunas/tabelas v3
    const v2Db = new DatabaseSync(dbPath);
    v2Db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE employees (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL,
        department TEXT NOT NULL,
        manager_name TEXT NOT NULL,
        hire_date TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        position_id INTEGER,
        is_mentor INTEGER NOT NULL DEFAULT 0,
        mentor_expertise TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE cycles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('planned', 'active', 'closed')),
        description TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE pdis (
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
      CREATE TABLE pdi_objectives (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        pdi_id INTEGER NOT NULL REFERENCES pdis(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        competency TEXT NOT NULL,
        competency_id INTEGER,
        category TEXT NOT NULL CHECK (category IN ('technical', 'behavioral', 'leadership', 'business')),
        success_indicator TEXT NOT NULL,
        priority TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE pdi_actions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        objective_id INTEGER NOT NULL REFERENCES pdi_objectives(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        model_70_20_10 TEXT NOT NULL CHECK (model_70_20_10 IN ('70_experience', '20_social', '10_formal')),
        due_date TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('not_started', 'in_progress', 'completed', 'blocked')),
        progress INTEGER NOT NULL DEFAULT 0,
        evidence_notes TEXT NOT NULL DEFAULT '',
        training_id INTEGER,
        mentor_employee_id INTEGER,
        estimated_cost REAL NOT NULL DEFAULT 0,
        completed_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE pdi_checkins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        pdi_id INTEGER NOT NULL REFERENCES pdis(id) ON DELETE CASCADE,
        checkin_date TEXT NOT NULL,
        author_name TEXT NOT NULL,
        author_role TEXT NOT NULL,
        summary TEXT NOT NULL,
        achievements TEXT NOT NULL DEFAULT '',
        blockers TEXT NOT NULL DEFAULT '',
        next_steps TEXT NOT NULL DEFAULT '',
        sentiment TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE job_positions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        department TEXT NOT NULL,
        track_id INTEGER,
        level_order INTEGER NOT NULL DEFAULT 1,
        is_critical INTEGER NOT NULL DEFAULT 0,
        description TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE performance_reviews (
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
      CREATE TABLE succession_candidates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        position_id INTEGER NOT NULL REFERENCES job_positions(id) ON DELETE CASCADE,
        employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        readiness TEXT NOT NULL CHECK (readiness IN ('ready_now', 'ready_1_2_years', 'ready_3_plus')),
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        UNIQUE (position_id, employee_id)
      );
      PRAGMA user_version = 2;
      INSERT INTO employees (name, email, role, department, manager_name, hire_date, active, created_at, updated_at)
        VALUES ('Ana Lima', 'ana@empresa.com.br', 'PM', 'Produto', 'Carlos', '2024-01-01', 1, '2026-01-01', '2026-01-01');
      INSERT INTO cycles (name, start_date, end_date, status, description, created_at, updated_at)
        VALUES ('Ciclo 2026', '2026-01-01', '2026-12-31', 'active', '', '2026-01-01', '2026-01-01');
      INSERT INTO job_positions (name, department, level_order, is_critical, created_at, updated_at)
        VALUES ('Head de Produto', 'Produto', 4, 1, '2026-01-01', '2026-01-01');
      INSERT INTO performance_reviews (employee_id, cycle_id, performance, potential, reviewer_name, notes, created_at, updated_at)
        VALUES (1, 1, 2, 3, 'Carlos', 'Alto potencial', '2026-01-01', '2026-01-01');
      INSERT INTO succession_candidates (position_id, employee_id, readiness, notes, created_at)
        VALUES (1, 1, 'ready_1_2_years', 'Em preparo', '2026-01-01');
    `);
    v2Db.close();

    const backupPath = backupBeforeMigration(dbPath);
    expect(backupPath).not.toBeNull();
    expect(fs.existsSync(backupPath!)).toBe(true);

    const db = new DatabaseSync(dbPath);
    try {
      db.exec('PRAGMA foreign_keys = ON;');
      initializeDatabase(db);
      expect(getSchemaVersion(db)).toBe(CURRENT_SCHEMA_VERSION);

      const migratedReview = db
        .prepare(
          'SELECT calibration_status, initial_performance, initial_potential FROM performance_reviews WHERE id = 1',
        )
        .get() as {
        calibration_status: string;
        initial_performance: number;
        initial_potential: number;
      };
      expect(migratedReview).toEqual({
        calibration_status: 'draft',
        initial_performance: 2,
        initial_potential: 3,
      });

      const migratedCand = db
        .prepare('SELECT development_pdi_id FROM succession_candidates WHERE id = 1')
        .get() as { development_pdi_id: number | null };
      expect(migratedCand.development_pdi_id).toBeNull();
    } finally {
      db.close();
    }
  });

  it('migra banco v3 preservando PDIs e criando tabelas da versão v4', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdi-migration-v3-'));
    tempDirs.push(tmpDir);
    const dbPath = path.join(tmpDir, 'pdi.sqlite');

    const v3Db = new DatabaseSync(dbPath);
    v3Db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE employees (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL,
        department TEXT NOT NULL,
        manager_name TEXT NOT NULL,
        hire_date TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        position_id INTEGER,
        is_mentor INTEGER NOT NULL DEFAULT 0,
        mentor_expertise TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE cycles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('planned', 'active', 'closed')),
        description TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE pdis (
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
      CREATE TABLE pdi_objectives (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        pdi_id INTEGER NOT NULL REFERENCES pdis(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        competency TEXT NOT NULL,
        competency_id INTEGER,
        category TEXT NOT NULL CHECK (category IN ('technical', 'behavioral', 'leadership', 'business')),
        success_indicator TEXT NOT NULL,
        priority TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE competencies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        category TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE trainings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        provider TEXT NOT NULL,
        modality TEXT NOT NULL,
        origin TEXT NOT NULL,
        workload_hours INTEGER NOT NULL DEFAULT 0,
        cost REAL NOT NULL DEFAULT 0,
        url TEXT NOT NULL DEFAULT '',
        competency_id INTEGER,
        description TEXT NOT NULL DEFAULT '',
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE pdi_actions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        objective_id INTEGER NOT NULL REFERENCES pdi_objectives(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        model_70_20_10 TEXT NOT NULL,
        due_date TEXT NOT NULL,
        status TEXT NOT NULL,
        progress INTEGER NOT NULL DEFAULT 0,
        evidence_notes TEXT NOT NULL DEFAULT '',
        training_id INTEGER,
        mentor_employee_id INTEGER,
        estimated_cost REAL NOT NULL DEFAULT 0,
        completed_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      PRAGMA user_version = 3;
      INSERT INTO employees (name, email, role, department, manager_name, hire_date, active, created_at, updated_at)
        VALUES ('Carlos Dias', 'carlos@empresa.com.br', 'Tech Lead', 'Engenharia', 'Diretor', '2023-01-01', 1, '2026-01-01', '2026-01-01');
      INSERT INTO cycles (name, start_date, end_date, status, description, created_at, updated_at)
        VALUES ('Ciclo 2026', '2026-01-01', '2026-12-31', 'active', '', '2026-01-01', '2026-01-01');
      INSERT INTO pdis (employee_id, cycle_id, title, career_goal, status, created_at, updated_at)
        VALUES (1, 1, 'PDI v3 Existente', 'Escalar arquitetura', 'active', '2026-01-01', '2026-01-01');
    `);
    v3Db.close();

    const db = new DatabaseSync(dbPath);
    try {
      db.exec('PRAGMA foreign_keys = ON;');
      initializeDatabase(db);
      expect(getSchemaVersion(db)).toBe(CURRENT_SCHEMA_VERSION);

      const migratedPdi = db
        .prepare('SELECT title, plan_type, carried_from_pdi_id FROM pdis WHERE id = 1')
        .get() as {
        title: string;
        plan_type: string;
        carried_from_pdi_id: number | null;
      };
      expect(migratedPdi).toEqual({
        title: 'PDI v3 Existente',
        plan_type: 'career_pdi',
        carried_from_pdi_id: null,
      });

      const tables = db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('employee_competency_history', 'continuous_feedbacks', 'strategic_okrs', 'training_requests', 'training_evaluations')",
        )
        .all() as unknown as Array<{ name: string }>;
      expect(tables).toHaveLength(5);
    } finally {
      db.close();
    }
  });

  it('migra banco v4 preservando colaboradores com max_mentees padrão e criando tabelas da versão v5', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdi-migration-v4-'));
    tempDirs.push(tmpDir);
    const dbPath = path.join(tmpDir, 'pdi.sqlite');

    const v4Db = new DatabaseSync(dbPath);
    v4Db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE employees (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL,
        department TEXT NOT NULL,
        manager_name TEXT NOT NULL,
        hire_date TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        position_id INTEGER,
        is_mentor INTEGER NOT NULL DEFAULT 0,
        mentor_expertise TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE cycles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        status TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE competencies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        category TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      PRAGMA user_version = 4;
      INSERT INTO employees (name, email, role, department, manager_name, hire_date, active, created_at, updated_at)
        VALUES ('Paula Rocha', 'paula@empresa.com.br', 'Designer', 'Produto', 'Camila', '2024-02-01', 1, '2026-01-01', '2026-01-01');
    `);
    v4Db.close();

    const db = new DatabaseSync(dbPath);
    try {
      db.exec('PRAGMA foreign_keys = ON;');
      initializeDatabase(db);
      expect(getSchemaVersion(db)).toBe(CURRENT_SCHEMA_VERSION);

      const migratedEmp = db
        .prepare('SELECT name, max_mentees FROM employees WHERE id = 1')
        .get() as { name: string; max_mentees: number };
      expect(migratedEmp).toEqual({ name: 'Paula Rocha', max_mentees: 3 });

      const v5Tables = db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('mentorship_requests', 'mentorship_sessions', 'compliance_requirements', 'employee_certifications', 'global_audit_logs')",
        )
        .all() as unknown as Array<{ name: string }>;
      expect(v5Tables).toHaveLength(5);
    } finally {
      db.close();
    }
  });

  it('migra banco v5 preservando feedbacks SBI legados e criando estruturas v6', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdi-migration-v5-'));
    tempDirs.push(tmpDir);
    const dbPath = path.join(tmpDir, 'pdi.sqlite');

    const v5Db = new DatabaseSync(dbPath);
    v5Db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE employees (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL,
        department TEXT NOT NULL,
        manager_name TEXT NOT NULL,
        hire_date TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        position_id INTEGER,
        is_mentor INTEGER NOT NULL DEFAULT 0,
        mentor_expertise TEXT NOT NULL DEFAULT '',
        max_mentees INTEGER NOT NULL DEFAULT 3,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE cycles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        status TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE competencies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        category TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE strategic_okrs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        cycle_id INTEGER NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
        department TEXT NOT NULL,
        title TEXT NOT NULL,
        key_results TEXT NOT NULL,
        owner_name TEXT NOT NULL,
        progress INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'on_track',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE pdis (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
        cycle_id INTEGER NOT NULL REFERENCES cycles(id) ON DELETE RESTRICT,
        title TEXT NOT NULL,
        career_goal TEXT NOT NULL,
        strengths TEXT NOT NULL DEFAULT '',
        improvement_areas TEXT NOT NULL DEFAULT '',
        plan_type TEXT NOT NULL DEFAULT 'career_pdi',
        carried_from_pdi_id INTEGER,
        employee_acknowledged_at TEXT,
        employee_acknowledged_by TEXT NOT NULL DEFAULT '',
        manager_acknowledged_at TEXT,
        manager_acknowledged_by TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE pdi_objectives (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        pdi_id INTEGER NOT NULL REFERENCES pdis(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        competency TEXT NOT NULL,
        competency_id INTEGER REFERENCES competencies(id) ON DELETE SET NULL,
        okr_id INTEGER REFERENCES strategic_okrs(id) ON DELETE SET NULL,
        category TEXT NOT NULL,
        success_indicator TEXT NOT NULL,
        priority TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE continuous_feedbacks (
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
      PRAGMA user_version = 5;
      INSERT INTO employees (name, email, role, department, manager_name, hire_date, active, created_at, updated_at)
        VALUES ('Carlos Dias', 'carlos@empresa.com.br', 'Analista', 'Produto', 'Camila', '2024-02-01', 1, '2026-01-01', '2026-01-01');
      INSERT INTO cycles (name, start_date, end_date, status, description, created_at, updated_at)
        VALUES ('Ciclo 2026', '2026-01-01', '2026-12-31', 'active', '', '2026-01-01', '2026-01-01');
      INSERT INTO pdis (employee_id, cycle_id, title, career_goal, status, created_at, updated_at)
        VALUES (1, 1, 'PDI Carlos', 'Crescer em Produto', 'active', '2026-01-01', '2026-01-01');
      INSERT INTO pdi_objectives (pdi_id, title, competency, category, success_indicator, priority, created_at, updated_at)
        VALUES (1, 'Melhorar métricas', 'Analytics', 'business', 'Painel publicado', 'high', '2026-01-01', '2026-01-01');
      INSERT INTO continuous_feedbacks (employee_id, author_name, author_role, kind, situation, behavior, impact, converted_objective_id, created_at)
        VALUES (1, 'Camila', 'manager', 'constructive', 'Review Q1', 'Faltou análise de coorte', 'Decisão adiada', 1, '2026-01-10');
    `);
    v5Db.close();

    const db = new DatabaseSync(dbPath);
    try {
      db.exec('PRAGMA foreign_keys = ON;');
      initializeDatabase(db);
      expect(getSchemaVersion(db)).toBe(CURRENT_SCHEMA_VERSION);

      const migratedFb = db
        .prepare(
          'SELECT framework, visibility, direction, converted_pdi_id FROM continuous_feedbacks WHERE id = 1',
        )
        .get() as {
        framework: string;
        visibility: string;
        direction: string;
        converted_pdi_id: number | null;
      };
      expect(migratedFb).toEqual({
        framework: 'sbi',
        visibility: 'shared',
        direction: 'manager_to_employee',
        converted_pdi_id: 1,
      });

      const backfilledLink = db
        .prepare(
          'SELECT feedback_id, pdi_id, objective_id, link_type FROM feedback_pdi_links WHERE feedback_id = 1',
        )
        .get() as {
        feedback_id: number;
        pdi_id: number;
        objective_id: number;
        link_type: string;
      };
      expect(backfilledLink).toEqual({
        feedback_id: 1,
        pdi_id: 1,
        objective_id: 1,
        link_type: 'objective',
      });

      const v6Tables = db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('feedback_requests', 'feedback_pdi_links')",
        )
        .all() as unknown as Array<{ name: string }>;
      expect(v6Tables).toHaveLength(2);
    } finally {
      db.close();
    }
  });

  it('migra banco v6 preservando PDIs e criando estruturas da versão v7', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdi-migration-v6-'));
    tempDirs.push(tmpDir);
    const dbPath = path.join(tmpDir, 'pdi.sqlite');

    const v6Db = new DatabaseSync(dbPath);
    v6Db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE employees (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL,
        department TEXT NOT NULL,
        manager_name TEXT NOT NULL,
        hire_date TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        position_id INTEGER,
        is_mentor INTEGER NOT NULL DEFAULT 0,
        mentor_expertise TEXT NOT NULL DEFAULT '',
        max_mentees INTEGER NOT NULL DEFAULT 3,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE cycles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        status TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE competencies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        category TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE pdis (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
        cycle_id INTEGER NOT NULL REFERENCES cycles(id) ON DELETE RESTRICT,
        title TEXT NOT NULL,
        career_goal TEXT NOT NULL,
        strengths TEXT NOT NULL DEFAULT '',
        improvement_areas TEXT NOT NULL DEFAULT '',
        plan_type TEXT NOT NULL DEFAULT 'career_pdi',
        carried_from_pdi_id INTEGER,
        employee_acknowledged_at TEXT,
        employee_acknowledged_by TEXT NOT NULL DEFAULT '',
        manager_acknowledged_at TEXT,
        manager_acknowledged_by TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE pdi_objectives (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        pdi_id INTEGER NOT NULL REFERENCES pdis(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        competency TEXT NOT NULL,
        competency_id INTEGER,
        okr_id INTEGER,
        category TEXT NOT NULL,
        success_indicator TEXT NOT NULL,
        priority TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE pdi_actions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        objective_id INTEGER NOT NULL REFERENCES pdi_objectives(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        model_70_20_10 TEXT NOT NULL,
        due_date TEXT NOT NULL,
        status TEXT NOT NULL,
        progress INTEGER NOT NULL DEFAULT 0,
        evidence_notes TEXT NOT NULL DEFAULT '',
        training_id INTEGER,
        mentor_employee_id INTEGER,
        estimated_cost REAL NOT NULL DEFAULT 0,
        completed_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE continuous_feedbacks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        author_name TEXT NOT NULL,
        author_role TEXT NOT NULL,
        kind TEXT NOT NULL,
        framework TEXT NOT NULL DEFAULT 'sbi',
        visibility TEXT NOT NULL DEFAULT 'shared',
        direction TEXT NOT NULL DEFAULT 'manager_to_employee',
        severity TEXT NOT NULL DEFAULT 'medium',
        competency_id INTEGER,
        cycle_id INTEGER,
        request_id INTEGER,
        situation TEXT NOT NULL,
        behavior TEXT NOT NULL,
        impact TEXT NOT NULL,
        feedforward TEXT NOT NULL DEFAULT '',
        values_tags TEXT NOT NULL DEFAULT '[]',
        acknowledged_at TEXT,
        acknowledged_by TEXT NOT NULL DEFAULT '',
        employee_response TEXT NOT NULL DEFAULT '',
        employee_responded_at TEXT,
        helpful_rating INTEGER,
        converted_objective_id INTEGER,
        converted_pdi_id INTEGER,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      PRAGMA user_version = 6;
      INSERT INTO employees (name, email, role, department, manager_name, hire_date, active, created_at, updated_at)
        VALUES ('Mariana Costa', 'mariana@empresa.com.br', 'Dev', 'Engenharia', 'Rafael', '2024-01-01', 1, '2026-01-01', '2026-01-01');
      INSERT INTO cycles (name, start_date, end_date, status, description, created_at, updated_at)
        VALUES ('Ciclo 2026', '2026-01-01', '2026-12-31', 'active', '', '2026-01-01', '2026-01-01');
      INSERT INTO pdis (employee_id, cycle_id, title, career_goal, status, created_at, updated_at)
        VALUES (1, 1, 'PDI v6 Existente', 'Liderança técnica', 'active', '2026-01-01', '2026-01-01');
    `);
    v6Db.close();

    const db = new DatabaseSync(dbPath);
    try {
      db.exec('PRAGMA foreign_keys = ON;');
      initializeDatabase(db);
      expect(getSchemaVersion(db)).toBe(CURRENT_SCHEMA_VERSION);

      const migratedPdi = db
        .prepare('SELECT title, created_by_role, career_aspirations FROM pdis WHERE id = 1')
        .get() as { title: string; created_by_role: string; career_aspirations: string };
      expect(migratedPdi).toEqual({
        title: 'PDI v6 Existente',
        created_by_role: 'employee',
        career_aspirations: '',
      });

      const v7Tables = db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('development_backlog_items', 'pdi_comments', 'pdi_versions', 'pdi_support_commitments', 'pdi_change_requests', 'reflection_entries', 'pulse_checkins', 'one_on_one_meetings', 'internal_opportunities', 'kudos_posts', 'ai_interactions', 'integration_configs')",
        )
        .all() as unknown as Array<{ name: string }>;
      expect(v7Tables).toHaveLength(12);
    } finally {
      db.close();
    }
  });
});
