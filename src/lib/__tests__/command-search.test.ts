import assert from 'node:assert/strict';
import { searchWorkspaceItems } from '../command-search';
import type { CareerPipeline, NoteItem, Task, Transaction } from '@/types/database';

console.log('Testing Cross-Module CommandBar Search...');

const mockData = {
  tasks: [
    {
      id: 't1',
      project_id: null,
      title: 'Review Gojek API docs',
      status: 'todo',
      priority: 1,
      is_daily_focus: true,
      due_date: null,
      completed_at: null,
    } satisfies Task,
  ],
  careerItems: [
    {
      id: 'c1',
      entity_name: 'Gojek',
      role_or_program: 'Frontend Intern',
      category: 'internship',
      stage: 'interview',
      applied_date: null,
      deadline: null,
      platform_source: null,
      work_type: 'hybrid',
      location: null,
      resume_version: null,
      stipend_or_salary: null,
      contact_person: null,
      next_follow_up_date: null,
      portal_url: null,
      notes: null,
    } satisfies CareerPipeline,
  ],
  notes: [
    {
      id: 'n1',
      title: 'Interview Prep Notes',
      content: 'System design notes for Gojek',
      type: 'note',
      tags: ['career'],
      is_pinned: false,
      updated_at: '2026-12-03T00:00:00Z',
    } satisfies NoteItem,
  ],
  transactions: [
    {
      id: 'tx1',
      wallet_id: 'w-bca',
      to_wallet_id: null,
      project_id: null,
      type: 'expense',
      category: 'Makan & Minum',
      amount: 25000,
      note: 'Kopi Gojek',
      transaction_date: '2026-12-03',
    } satisfies Transaction,
  ],
};

assert.deepEqual(searchWorkspaceItems('', mockData), [], 'Empty query returns no results');
assert.deepEqual(searchWorkspaceItems('/task foo', mockData), [], 'Slash commands bypass live search');

const matches = searchWorkspaceItems('gojek', mockData);
assert.equal(matches.length, 4, 'Matches across all 4 modules');
assert.equal(matches[0].moduleTab, 'tasks');
assert.equal(matches[1].moduleTab, 'career');
assert.equal(matches[2].moduleTab, 'notes');
assert.equal(matches[3].moduleTab, 'finance');

console.log('Cross-Module CommandBar Search tests passed!');
