import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  createEmployeeSchema,
  updateEmployeeSchema,
} from '../../shared/schemas.js';
import {
  HttpError,
  parsePositiveIntParam,
} from '../middleware/errorHandler.js';
import {
  parseBody,
  parseOptionalString,
} from '../middleware/validate.js';
import { EmployeeRepository } from '../repositories/employeeRepository.js';

export function createEmployeesRouter(db: DatabaseSync): Router {
  const router = Router();
  const repo = new EmployeeRepository(db);

  router.get('/', (req, res) => {
    const search = parseOptionalString(req.query.search);
    const department = parseOptionalString(req.query.department);
    const activeOnly = req.query.activeOnly === 'true';
    res.json(repo.list({ search, department, activeOnly }));
  });

  router.get('/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const employee = repo.getById(id);
    if (!employee) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }
    res.json(employee);
  });

  router.post('/', (req, res) => {
    const input = parseBody(createEmployeeSchema, req.body);
    const created = repo.create(input);
    res.status(201).json(created);
  });

  router.put('/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateEmployeeSchema, req.body);
    const updated = repo.update(id, input);
    if (!updated) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }
    res.json(updated);
  });

  router.delete('/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const removed = repo.remove(id);
    if (!removed) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }
    res.status(204).send();
  });

  return router;
}
