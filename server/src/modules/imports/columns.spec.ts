import type { PersonTypeSettings } from '../people/person-fields';
import { planColumns, readRow } from './columns';

const settings: PersonTypeSettings = {
  fields: [
    { field: 'identifier', use: 'required', label: 'CMS No' },
    { field: 'guardianName', use: 'optional', label: 'Father name' },
    { field: 'departmentId', use: 'required', label: 'Faculty' },
    { field: 'notes', use: 'hidden', label: 'Notes' },
  ],
  customFields: [
    {
      key: 'student_id',
      label: 'Student ID',
      type: 'text',
      required: false,
      options: [],
    },
  ],
};

describe('planColumns', () => {
  it("understands the old system's template", () => {
    const plan = planColumns(
      ['cms_no', 'full_name', 'father_name', 'department_code', 'student_id'],
      settings,
    );
    expect(plan.missing).toEqual([]);
    expect(plan.ignored).toEqual([]);
    expect(plan.targets.get('student_id')).toEqual({
      kind: 'custom',
      key: 'student_id',
    });
  });

  it('understands labels in any style, and names what is missing', () => {
    const plan = planColumns(['FATHER-NAME', 'Name', 'Remarks'], settings);
    expect(plan.targets.size).toBe(2);
    expect(plan.ignored).toEqual(['Remarks']);
    expect(plan.missing).toEqual(['CMS No', 'Faculty']);
  });
});

it('uses the first department column that has a value', () => {
  const plan = planColumns(
    ['cms_no', 'name', 'department_name', 'department_code'],
    settings,
  );
  const read = (department_name: string, department_code: string): unknown =>
    readRow(
      { cms_no: '1', name: 'A', department_name, department_code },
      plan,
      (_field, text) => (text === 'DCI' ? 'id-1' : null),
    );
  expect(read('', 'DCI')).toMatchObject({
    input: { departmentId: 'id-1' },
    problems: {},
  });
  expect(read('', 'XYZ')).toMatchObject({
    problems: { departmentId: '"XYZ" is not in the list' },
  });
});
