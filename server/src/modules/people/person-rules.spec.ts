import type { PersonTypeSettings } from './person-fields';
import { applyMask, checkPerson } from './person-rules';

const settings: PersonTypeSettings = {
  fields: [
    { field: 'identifier', use: 'required', label: 'CMS No' },
    {
      field: 'nationalId',
      use: 'required',
      label: 'CNIC',
      mask: '#####-#######-#',
    },
    { field: 'guardianName', use: 'optional', label: 'Father name' },
    { field: 'email', use: 'optional', label: 'Email' },
    { field: 'phone', use: 'optional', label: 'Phone' },
    { field: 'issueDate', use: 'optional', label: 'Issued' },
    { field: 'validTill', use: 'optional', label: 'Valid till' },
    { field: 'notes', use: 'hidden', label: 'Notes' },
  ],
  customFields: [
    {
      key: 'blood_group',
      label: 'Blood group',
      type: 'choice',
      required: true,
      options: ['A+', 'O-'],
    },
    {
      key: 'hostel',
      label: 'Hostel',
      type: 'yes_no',
      required: false,
      options: [],
    },
    {
      key: 'room',
      label: 'Room',
      type: 'number',
      required: false,
      options: [],
    },
  ],
};

const valid = {
  fullName: ' Ada   Lovelace ',
  identifier: 'f22-bba-0003',
  nationalId: '3520212345671',
  customFields: { blood_group: 'o-' },
};

describe('checkPerson', () => {
  it('cleans up acceptable details', () => {
    const { values, problems } = checkPerson(settings, {
      ...valid,
      email: 'Ada@Example.com',
      phone: '(0300) 123-4567',
      validTill: '31/12/2026',
      customFields: { blood_group: 'o-', hostel: 'Yes', room: '12' },
    });
    expect(problems).toEqual({});
    expect(values).toEqual({
      fullName: 'Ada Lovelace',
      identifier: 'F22-BBA-0003',
      nationalId: '35202-1234567-1',
      guardianName: null,
      email: 'ada@example.com',
      phone: '03001234567',
      issueDate: null,
      validTill: '2026-12-31',
      customFields: { blood_group: 'O-', hostel: true, room: 12 },
    });
  });

  it('reports every problem at once, by field and with its own label', () => {
    const { problems } = checkPerson(settings, {
      fullName: '',
      nationalId: '123',
      email: 'nope',
      issueDate: '2026-02-30',
      customFields: { blood_group: 'Z', room: 'ground floor' },
    });
    expect(problems).toEqual({
      fullName: 'Enter a name',
      identifier: 'CMS No is required',
      nationalId: 'Enter 13 digits, like 00000-0000000-0',
      email: 'This is not a valid email address',
      issueDate: 'Use a date like 2026-01-31 or 31/01/2026',
      'customFields.blood_group': 'Use one of: A+, O-',
      'customFields.room': 'This is not a number',
    });
  });

  it.each(['24234k234', "O'Brien", 'Ali-Raza', 'Ali_Raza', 'Dr. Ali', 'Ali2'])(
    'rejects %s as a name',
    (name) => {
      const { problems } = checkPerson(settings, {
        ...valid,
        fullName: name,
        guardianName: name,
      });
      expect(problems).toEqual({
        fullName: 'Use only letters and spaces',
        guardianName: 'Use only letters and spaces',
      });
    },
  );

  it.each(['Ayesha Khan', 'José', 'عائشہ خان'])('accepts %s', (fullName) => {
    expect(checkPerson(settings, { ...valid, fullName }).problems).toEqual({});
  });

  it('rejects an expiry before the issue date', () => {
    const { problems } = checkPerson(settings, {
      ...valid,
      issueDate: '2026-05-01',
      validTill: '2026-04-30',
    });
    expect(problems).toHaveProperty('validTill');
  });

  it('leaves hidden fields out, so saving a form cannot erase them', () => {
    const { values } = checkPerson(settings, { ...valid, notes: 'secret' });
    expect(values).not.toHaveProperty('notes');
  });
});

describe('applyMask', () => {
  it.each([
    ['3520212345671', '35202-1234567-1'],
    ['35202 1234567 1', '35202-1234567-1'],
    ['352021234567', null],
    ['35202-1234567-X', null],
  ])('turns %s into %s', (text, expected) => {
    expect(applyMask(text, '#####-#######-#')).toBe(expected);
  });
});
