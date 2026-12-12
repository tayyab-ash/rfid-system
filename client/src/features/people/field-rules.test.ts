import { checkName, formatWithMask } from './field-rules';

const CNIC = '#####-#######-#';

it.each([
  ['35202', '35202'],
  ['352021', '35202-1'],
  ['3520212345671', '35202-1234567-1'],
  ['35202 1234567 1', '35202-1234567-1'],
  ['', ''],
  // Too long or not a number: left for the check to report
  ['35202123456712', '35202123456712'],
  ['35202x', '35202x'],
])('formats %s as %s', (text, expected) => {
  expect(formatWithMask(text, CNIC)).toBe(expected);
});

it.each([
  ['Ayesha Khan', true],
  ['عائشہ خان', true],
  ['24234k234', 'Use only letters and spaces'],
  ["O'Brien", 'Use only letters and spaces'],
])('checks the name %s', (name, expected) => {
  expect(checkName(name)).toBe(expected);
});
