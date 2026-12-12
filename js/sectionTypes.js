/**
 * Section types decide which fields an entry has and what they are called.
 * Every entry stores the same generic fields (title, subtitle, start, end,
 * bullets); a type picks which of them appear in the editor and on the CV.
 *
 *   field definition: { label, placeholder?, suggestions?: string[], present?: boolean }
 *   item:    what one entry is called ("Add language")
 *   compact: 'always' | 'optional' — show entries as "Title: subtitle" on one line
 */

const START = { label: 'Start date' };
const END = { label: 'End date', present: true };
const SINGLE_DATE = { label: 'Date' };

export const SECTION_TYPES = {
  education: {
    label: 'Education',
    item: 'qualification',
    fields: {
      title: { label: 'Degree or qualification', placeholder: 'e.g. BSc in Computer Science' },
      subtitle: { label: 'School or university', placeholder: 'e.g. University of Manchester' },
      start: START,
      end: END,
      bullets: { label: 'Details', placeholder: 'e.g. First Class Honours, GPA 3.9/4.0' },
    },
  },
  experience: {
    label: 'Work experience or internships',
    item: 'position',
    fields: {
      title: { label: 'Job title', placeholder: 'e.g. Software Engineering Intern' },
      subtitle: { label: 'Employer and location', placeholder: 'e.g. Acme Ltd, London' },
      start: START,
      end: END,
      bullets: { label: 'What you did', placeholder: 'e.g. Built a dashboard used by 200+ staff' },
    },
  },
  projects: {
    label: 'Projects',
    item: 'project',
    fields: {
      title: { label: 'Project name', placeholder: 'e.g. Weather Forecast App' },
      subtitle: { label: 'Context, tools or link', placeholder: 'e.g. Personal project | React, Node.js' },
      start: START,
      end: END,
      bullets: { label: 'What you did and achieved', placeholder: 'e.g. Reached 1,000 users in the first month' },
    },
  },
  activities: {
    label: 'Activities and volunteering',
    item: 'activity',
    fields: {
      title: { label: 'Role', placeholder: 'e.g. Treasurer' },
      subtitle: { label: 'Organisation', placeholder: 'e.g. Student Coding Society' },
      start: START,
      end: END,
      bullets: { label: 'What you did', placeholder: 'e.g. Organised weekly workshops for 50 members' },
    },
  },
  skills: {
    label: 'Skills',
    item: 'skill group',
    compact: 'always',
    fields: {
      title: { label: 'Skill group', placeholder: 'e.g. Programming' },
      subtitle: { label: 'Skills', placeholder: 'e.g. Python, SQL, JavaScript' },
    },
  },
  languages: {
    label: 'Languages',
    item: 'language',
    compact: 'always',
    fields: {
      title: { label: 'Language', placeholder: 'e.g. English' },
      subtitle: {
        label: 'Level',
        placeholder: 'Choose or type a level',
        suggestions: ['Native', 'Fluent', 'Advanced (C1)', 'Upper intermediate (B2)', 'Intermediate (B1)', 'Basic (A2)', 'Beginner (A1)'],
      },
    },
  },
  certifications: {
    label: 'Certifications',
    item: 'certificate',
    compact: 'optional',
    fields: {
      title: { label: 'Certificate', placeholder: 'e.g. AWS Certified Cloud Practitioner' },
      subtitle: { label: 'Issued by', placeholder: 'e.g. Amazon Web Services' },
      start: SINGLE_DATE,
    },
  },
  awards: {
    label: 'Awards and honours',
    item: 'award',
    compact: 'optional',
    fields: {
      title: { label: 'Award', placeholder: "e.g. Dean's List" },
      subtitle: { label: 'Awarded by', placeholder: 'e.g. University of Manchester' },
      start: SINGLE_DATE,
      bullets: { label: 'Details', placeholder: 'e.g. Top 5% of the faculty' },
    },
  },
  publications: {
    label: 'Publications',
    item: 'publication',
    fields: {
      title: { label: 'Title', placeholder: 'Title of the paper' },
      subtitle: { label: 'Authors and venue', placeholder: 'e.g. J. Doe, A. Author. Conference name' },
      start: SINGLE_DATE,
      bullets: { label: 'Notes', placeholder: 'e.g. Best paper award' },
    },
  },
  references: {
    label: 'References',
    item: 'reference',
    fields: {
      title: { label: 'Name', placeholder: 'e.g. Dr. Jane Doe' },
      subtitle: { label: 'Position and organisation', placeholder: 'e.g. Senior Lecturer, University of Manchester' },
      bullets: { label: 'Contact details', placeholder: 'e.g. jane.doe@university.edu' },
    },
  },
  custom: {
    label: 'Custom (all fields)',
    item: 'entry',
    compact: 'optional',
    fields: {
      title: { label: 'Title', placeholder: 'Title' },
      subtitle: { label: 'Subtitle', placeholder: 'Subtitle' },
      start: START,
      end: END,
      bullets: { label: 'Bullet points', placeholder: 'A bullet point' },
    },
  },
};

export const DEFAULT_TYPE = 'custom';

const TITLE_HINTS = [
  [/educat|academic background|qualification/i, 'education'],
  [/skill|competenc|technolog/i, 'skills'],
  [/language/i, 'languages'],
  [/certif|training|licen[cs]e|course/i, 'certifications'],
  [/award|honou?r|scholarship|achievement/i, 'awards'],
  [/publication|paper/i, 'publications'],
  [/reference|referee/i, 'references'],
  [/project/i, 'projects'],
  [/extra.?curricular|activit|volunteer|leadership|societ/i, 'activities'],
  [/intern|employ|experience|work|career|position/i, 'experience'],
];

/** Best guess for sections saved before types existed. */
export function inferType(title = '') {
  return TITLE_HINTS.find(([pattern]) => pattern.test(title))?.[1] ?? DEFAULT_TYPE;
}

export const typeOf = (section) => SECTION_TYPES[section.type] ?? SECTION_TYPES[DEFAULT_TYPE];

export function isCompact(section) {
  const { compact } = typeOf(section);
  return compact === 'always' || (compact === 'optional' && section.compact);
}

/** The entry as the section type shows it: fields the type doesn't use are blanked (but kept in storage). */
export function visibleEntry(entry, section) {
  const { fields } = typeOf(section);
  return {
    ...entry,
    title: fields.title ? entry.title : '',
    subtitle: fields.subtitle ? entry.subtitle : '',
    start: fields.start ? entry.start : '',
    end: fields.end ? entry.end : '',
    bullets: fields.bullets ? entry.bullets : [],
  };
}
