import type { DatabaseSync } from 'node:sqlite';
import { runMigrations } from './migrations.js';

export function initializeDatabase(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS employees (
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

    CREATE TABLE IF NOT EXISTS cycles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('planned', 'active', 'closed')),
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pdis (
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

    CREATE TABLE IF NOT EXISTS pdi_objectives (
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

    CREATE TABLE IF NOT EXISTS pdi_actions (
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

    CREATE TABLE IF NOT EXISTS pdi_checkins (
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

    CREATE INDEX IF NOT EXISTS idx_pdis_employee_id ON pdis(employee_id);
    CREATE INDEX IF NOT EXISTS idx_pdis_cycle_id ON pdis(cycle_id);
    CREATE INDEX IF NOT EXISTS idx_objectives_pdi_id ON pdi_objectives(pdi_id);
    CREATE INDEX IF NOT EXISTS idx_actions_objective_id ON pdi_actions(objective_id);
    CREATE INDEX IF NOT EXISTS idx_actions_due_date ON pdi_actions(due_date);
    CREATE INDEX IF NOT EXISTS idx_checkins_pdi_id ON pdi_checkins(pdi_id);
  `);

  // Schema v1 acima é a base; versões seguintes são aplicadas incrementalmente.
  runMigrations(db);
}
