const creditOptions = ['1', '1.5', '2', '3', '4', '5', '20'];
const gradeOptions = [['10','S'], ['9','A'], ['8','B'], ['7','C'], ['6','D'], ['5','E'], ['0','F']];
const blankSubject = () => ({name:'', credits:'0', grades:'-1'});
const blankSheet = () => ({version:1, subjects:[blankSubject()], prevCGPA:'', prevCredits:''});

function decodeSheet(raw) {
  const sheet = Array.isArray(raw) ? {
    version:1, subjects:raw, prevCGPA:raw[0]?.prevCGPA ?? '', prevCredits:raw[0]?.prevCredits ?? ''
  } : raw;
  if (sheet?.version !== 1 || !Array.isArray(sheet.subjects) || sheet.subjects.length < 1 || sheet.subjects.length > 20)
    throw Error('Choose a worksheet with 1 to 20 subjects.');
  const subjects = sheet.subjects.map((row, i) => {
    if (typeof row?.name !== 'string' || !['0', ...creditOptions].includes(String(row.credits)) ||
      !['-1', ...gradeOptions.map(([v]) => v)].includes(String(row.grades)))
      throw Error('Check the subject in row ' + (i+1) + '.');
    return {name:row.name, credits:String(row.credits), grades:String(row.grades)};
  });
  for (const key of ['prevCGPA','prevCredits']) {
    if (!['number','string'].includes(typeof sheet[key])) throw Error('Invalid previous results.');
  }
  return {version:1, subjects, prevCGPA:String(sheet.prevCGPA), prevCredits:String(sheet.prevCredits)};
}

function calculate(sheet) {
  let credits = 0, points = 0;
  for (const [i,row] of sheet.subjects.entries()) {
    if (!row.name.trim() && row.credits === '0' && row.grades === '-1') continue;
    if (row.credits === '0' || row.grades === '-1')
      throw Error('Choose credits and a grade for subject ' + (i+1) + '.');
    credits += Number(row.credits);
    points += Number(row.credits) * Number(row.grades);
  }
  if (!credits) throw Error('Enter credits and a grade for at least one subject.');
  const prior = Number(sheet.prevCGPA), completed = Number(sheet.prevCredits);
  if (sheet.prevCGPA || sheet.prevCredits) {
    const decimal = /^(?:\d+(?:\.\d*)?|\.\d+)$/;
    if (![sheet.prevCGPA,sheet.prevCredits].every(v => decimal.test(v) && Number.isFinite(Number(v))) ||
      prior > 10 || completed <= 0) throw Error('Enter both a previous CGPA from 0 to 10 and positive completed credits.');
  }
  return {gpa:points/credits, cgpa:(points+prior*completed)/(credits+completed), credits};
}
